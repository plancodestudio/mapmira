from __future__ import annotations

import os
import random
import time
from typing import Any, Mapping, Optional, Tuple
from urllib.parse import quote

import httpx

from ._errors import MapmiraError
from ._operations import Operations
from ._version import __version__

DEFAULT_BASE_URL = "https://api.mapmira.com"


class Mapmira(Operations):
    """Synchronous client for the Mapmira API.

    Every method returns the ``data`` object of the answer (``bytes`` for map images) and raises
    :class:`MapmiraError` for error answers. 429 ``rate_limited`` and 503 answers are retried after
    ``Retry-After``. Show ``data["attribution"]`` wherever you display results.

    :param api_key: secret key (``sk_``). Defaults to the ``MAPMIRA_API_KEY`` environment variable.
    :param base_url: API base URL.
    :param timeout: seconds per attempt.
    :param max_retries: retries after 429 and 503 answers.
    :param max_retry_after: longest ``Retry-After`` to wait for, in seconds; longer ones are raised at once.
    :param transport: httpx transport, for example ``httpx.MockTransport`` in tests.
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        *,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float = 30.0,
        max_retries: int = 2,
        max_retry_after: float = 60.0,
        transport: Optional[httpx.BaseTransport] = None,
    ) -> None:
        api_key = api_key or os.environ.get("MAPMIRA_API_KEY")
        if not api_key:
            raise ValueError("Mapmira: pass api_key or set the MAPMIRA_API_KEY environment variable.")
        self.base_url = base_url.rstrip("/")
        self.max_retries = max_retries
        self.max_retry_after = max_retry_after
        self._http = httpx.Client(
            timeout=timeout,
            transport=transport,
            follow_redirects=True,  # map images over 4 MB answer 303 with a download Location
            headers={"Authorization": f"Bearer {api_key}", "User-Agent": f"mapmira-python/{__version__}"},
        )

    def close(self) -> None:
        self._http.close()

    def __enter__(self) -> "Mapmira":
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def __repr__(self) -> str:
        return f"Mapmira(base_url={self.base_url!r})"

    def _request(
        self,
        method: str,
        path: str,
        *,
        body: Any = None,
        params: Optional[Mapping[str, Any]] = None,
        repeat: Tuple[str, ...] = (),
        binary: bool = False,
        headers: Optional[Mapping[str, str]] = None,
    ) -> Any:
        url = self._url(path, params or {}, repeat)
        for attempt in range(self.max_retries + 1):
            response = self._http.request(method, url, json=body, headers=headers)
            if response.is_success:
                return response.content if binary else response.json()["data"]
            error = MapmiraError.from_response(response)
            delay = self._retry_delay(error, attempt)
            if delay is None:
                raise error
            time.sleep(delay)
        raise AssertionError("unreachable")

    def _retry_delay(self, error: MapmiraError, attempt: int) -> Optional[float]:
        if attempt >= self.max_retries or error.status not in (429, 503) or error.code == "quota_exceeded":
            return None
        delay = error.retry_after if error.retry_after is not None else 0.5 * 2**attempt * random.uniform(0.5, 1)
        return None if delay > self.max_retry_after else delay

    def _url(self, path: str, params: Mapping[str, Any], repeat: Tuple[str, ...]) -> str:
        query = []
        for name, value in params.items():
            if value is None:
                continue
            placeholder = "{" + name + "}"
            if placeholder in path:
                if value == "":
                    raise ValueError(f"Mapmira: {name} is required.")
                path = path.replace(placeholder, quote(str(value), safe=""))
            elif isinstance(value, (list, tuple)):
                if name in repeat:
                    query += [(name, v) for v in value]
                else:
                    query.append((name, ",".join(_text(v) for v in value)))
            else:
                query.append((name, value))
        if "{" in path:
            raise ValueError(f"Mapmira: missing path parameter in {path}")
        qs = "&".join(f"{quote(name, safe='')}={quote(_text(value), safe='')}" for name, value in query)
        return self.base_url + path + (f"?{qs}" if qs else "")


def _text(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)
