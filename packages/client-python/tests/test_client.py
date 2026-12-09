"""Unit tests with httpx.MockTransport (no network). Run: python -m unittest discover -s tests (or pytest)."""
from __future__ import annotations

import json
import os
import re
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, unquote, urlsplit

import httpx

import mapmira
from mapmira import Mapmira, MapmiraError

# The contract's recorded examples (copied from client-js/test/fixtures/examples.json).
FIXTURES = json.loads((Path(__file__).parent / "fixtures" / "examples.json").read_text(encoding="utf-8"))
OPERATIONS = FIXTURES["operations"]
ERRORS = FIXTURES["errors"]
API_KEY = "sk_test_not_a_real_key"

# GET operations whose required parameters have no example in the contract.
PARAMS = {
    "reverseGeocodeByQuery": {"coordinates": [2.2945, 48.8584], "language": "en"},
    "searchNearbyPlacesByQuery": {"coordinates": "-73.9855,40.758", "category": "fuel"},
    "autocomplete": {"q": "Berl"},
    "geocode": {"q": "5 Unter den Linden, Mitte, Berlin, 10117, Germany"},
}


def snake(name: str) -> str:
    return re.sub(r"(?<=[a-z0-9])([A-Z])", r"_\1", name).lower()


class Recorder:
    """A mock transport that answers from a queue (the last answer repeats) and records requests."""

    def __init__(self, *answers: httpx.Response) -> None:
        self.answers = list(answers)
        self.requests: list[httpx.Request] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        answer = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        return httpx.Response(answer.status_code, headers=answer.headers, content=answer.content)

    def client(self, **options) -> Mapmira:
        return Mapmira(API_KEY, transport=httpx.MockTransport(self), **options)


def problem(code: str, **headers: str) -> httpx.Response:
    body = ERRORS[code]
    return httpx.Response(body["status"], json=body, headers={"X-Request-Id": "req-123", **headers})


class ContractExamples(unittest.TestCase):
    def test_every_json_operation(self) -> None:
        for op_id, fx in OPERATIONS.items():
            if not fx["response"]:
                continue
            with self.subTest(op_id):
                rec = Recorder(httpx.Response(fx["status"], json=fx["response"]))
                method = getattr(rec.client(), snake(op_id))
                params = {**(fx["params"] or {}), **PARAMS.get(op_id, {})}
                if fx["request"] is not None:
                    data = method(fx["request"])
                else:
                    data = method(**{snake(k): v for k, v in params.items()})
                self.assertEqual(data, fx["response"]["data"])
                (request,) = rec.requests
                self.assertEqual(request.method, fx["method"])
                self.assertEqual(request.url.host, "api.mapmira.com")
                expected_path = re.sub(r"\{(\w+)\}", lambda m: str(params[m.group(1)]), fx["path"])
                self.assertEqual(unquote(request.url.path), expected_path)
                self.assertEqual(request.headers["Authorization"], f"Bearer {API_KEY}")
                if fx["request"] is not None:
                    self.assertEqual(json.loads(request.content), fx["request"])
                    self.assertEqual(request.headers["Content-Type"], "application/json")
                else:
                    self.assertEqual(request.content, b"")

    def test_static_map_returns_bytes(self) -> None:
        png = b"\x89PNG\r\n\x1a\n"
        rec = Recorder(httpx.Response(200, content=png, headers={"Content-Type": "image/png"}))
        image = rec.client().render_static_map(OPERATIONS["renderStaticMap"]["request"])
        self.assertEqual(image, png)

    def test_large_image_follows_303_without_the_key(self) -> None:
        rec = Recorder(
            httpx.Response(303, headers={"Location": "https://downloads.example.com/map.png?sig=1"}),
            httpx.Response(200, content=b"big", headers={"Content-Type": "image/png"}),
        )
        image = rec.client().render_static_map({"center": [13.4, 52.5], "zoom": 12})
        self.assertEqual(image, b"big")
        self.assertEqual(rec.requests[1].url.host, "downloads.example.com")
        self.assertNotIn("Authorization", rec.requests[1].headers)

    def test_query_lists_join_and_repeat(self) -> None:
        rec = Recorder(httpx.Response(200, content=b"img", headers={"Content-Type": "image/webp"}))
        rec.client().render_static_map_by_query(
            bbox=[13.3, 52.46, 13.47, 52.52], marker=["label:A|13.3,52.5", "label:B|13.4,52.5"], format="webp"
        )
        query = parse_qs(urlsplit(str(rec.requests[0].url)).query)
        self.assertEqual(query["bbox"], ["13.3,52.46,13.47,52.52"])
        self.assertEqual(query["marker"], ["label:A|13.3,52.5", "label:B|13.4,52.5"])
        self.assertEqual(query["format"], ["webp"])
        self.assertNotIn("zoom", query)

    def test_spaces_are_percent_encoded(self) -> None:
        rec = Recorder(httpx.Response(200, json=OPERATIONS["geocode"]["response"]))
        rec.client().geocode(q="Unter den Linden 5", countries=["DE", "AT"], proximity=[13.4, 52.52])
        self.assertEqual(rec.requests[0].url.query, b"q=Unter%20den%20Linden%205&proximity=13.4%2C52.52&countries=DE%2CAT")

    def test_base_url_and_path_parameter(self) -> None:
        rec = Recorder(httpx.Response(200, json=OPERATIONS["getPlace"]["response"]))
        rec.client(base_url="http://localhost:8787/").get_place("osm:n1@52.5,13.4", language="de")
        self.assertEqual(str(rec.requests[0].url), "http://localhost:8787/search/v1/places/osm%3An1%4052.5%2C13.4?language=de")


class Errors(unittest.TestCase):
    def test_problem_details(self) -> None:
        rec = Recorder(problem("invalid_field"))
        with self.assertRaises(MapmiraError) as caught:
            rec.client().snap_to_roads(OPERATIONS["snapToRoads"]["request"])
        error, body = caught.exception, ERRORS["invalid_field"]
        self.assertEqual((error.status, error.code, error.detail, error.field), (422, "invalid_field", body["detail"], body["field"]))
        self.assertEqual(error.request_id, "req-123")
        self.assertEqual(error.problem["type"], body["type"])
        self.assertTrue(str(error).startswith("422 invalid_field: "))

    def test_non_json_error_body(self) -> None:
        rec = Recorder(httpx.Response(502, text="<html>Bad gateway</html>", headers={"X-Request-Id": "gw-1"}))
        with self.assertRaises(MapmiraError) as caught:
            rec.client().get_status()
        self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.request_id), (502, "http_502", "gw-1"))


@mock.patch("mapmira._client.time.sleep")
class Retries(unittest.TestCase):
    def test_rate_limited_is_retried_after_retry_after(self, sleep: mock.Mock) -> None:
        fx = OPERATIONS["getStatus"]
        rec = Recorder(problem("rate_limited", **{"Retry-After": "2"}), httpx.Response(200, json=fx["response"]))
        self.assertEqual(rec.client().get_status(), fx["response"]["data"])
        self.assertEqual(len(rec.requests), 2)
        sleep.assert_called_once_with(2.0)

    def test_503_is_retried_up_to_max_retries(self, sleep: mock.Mock) -> None:
        rec = Recorder(problem("upstream_unavailable", **{"Retry-After": "1"}))
        with self.assertRaises(MapmiraError) as caught:
            rec.client(max_retries=1).get_status()
        self.assertEqual(caught.exception.code, "upstream_unavailable")
        self.assertEqual(caught.exception.retry_after, 1.0)
        self.assertEqual(len(rec.requests), 2)

    def test_other_errors_are_not_retried(self, sleep: mock.Mock) -> None:
        for code in ["invalid_field", "quota_exceeded", "internal_error", "not_implemented", "upstream_timeout"]:
            with self.subTest(code):
                rec = Recorder(problem(code, **{"Retry-After": "1"}))
                with self.assertRaises(MapmiraError):
                    rec.client().compute_route_matrix(OPERATIONS["computeRouteMatrix"]["request"])
                self.assertEqual(len(rec.requests), 1)
        sleep.assert_not_called()

    def test_long_retry_after_is_raised_at_once(self, sleep: mock.Mock) -> None:
        rec = Recorder(problem("rate_limited", **{"Retry-After": "3600"}))
        with self.assertRaises(MapmiraError):
            rec.client().get_status()
        self.assertEqual(len(rec.requests), 1)
        sleep.assert_not_called()


class Setup(unittest.TestCase):
    def test_api_key_from_environment(self) -> None:
        with mock.patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(ValueError):
                Mapmira()
        with mock.patch.dict(os.environ, {"MAPMIRA_API_KEY": "sk_test_from_env"}):
            with Mapmira() as client:
                self.assertEqual(client._http.headers["Authorization"], "Bearer sk_test_from_env")

    def test_versions(self) -> None:
        self.assertEqual(mapmira.CONTRACT_VERSION, FIXTURES["contractVersion"])
        pyproject = (Path(__file__).parents[1] / "pyproject.toml").read_text(encoding="utf-8")
        self.assertIn('path = "mapmira/_version.py"', pyproject)


if __name__ == "__main__":
    unittest.main()
