"""Python client for the Mapmira map API. See https://mapmira.com/docs/."""
from ._client import DEFAULT_BASE_URL, Mapmira
from ._errors import MapmiraError
from ._version import __version__
from .types import CONTRACT_VERSION

__all__ = ["Mapmira", "MapmiraError", "DEFAULT_BASE_URL", "CONTRACT_VERSION", "__version__"]
