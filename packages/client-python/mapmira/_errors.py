from __future__ import annotations

import email.utils
import time
from typing import Any, Dict, Optional

import httpx


class MapmiraError(Exception):
    """An error answer of the Mapmira API: RFC 9457 problem details with a stable ``code``.

    Branch on ``code``; ``detail`` is for people and may change.
    """

    def __init__(
        self,
        status: int,
        problem: Dict[str, Any],
        request_id: Optional[str] = None,
        retry_after: Optional[float] = None,
    ) -> None:
        self.status = status
        self.problem = problem
        self.code: str = problem.get("code") if isinstance(problem.get("code"), str) else f"http_{status}"
        self.detail: str = problem.get("detail") or problem.get("title") or f"HTTP {status}"
        self.field: Optional[str] = problem.get("field")
        self.request_id: Optional[str] = request_id or problem.get("requestId")
        self.retry_after = retry_after
        super().__init__(f"{status} {self.code}: {self.detail}")

    @classmethod
    def from_response(cls, response: httpx.Response) -> "MapmiraError":
        try:
            problem = response.json()
        except ValueError:
            problem = {}
        if not isinstance(problem, dict):
            problem = {}
        return cls(
            response.status_code,
            problem,
            response.headers.get("X-Request-Id"),
            parse_retry_after(response.headers.get("Retry-After")),
        )


def parse_retry_after(value: Optional[str]) -> Optional[float]:
    """``Retry-After`` in seconds: delay-seconds or an HTTP date."""
    if not value:
        return None
    value = value.strip()
    if value.isdigit():
        return float(value)
    try:
        return max(0.0, email.utils.parsedate_to_datetime(value).timestamp() - time.time())
    except (TypeError, ValueError):
        return None
