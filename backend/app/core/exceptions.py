"""Domain exceptions mapped cleanly to HTTP error codes."""

from __future__ import annotations


class DomainError(Exception):
    """Base domain error (HTTP 400)."""


class NotFoundError(DomainError):
    """Requested resource was not found (HTTP 404)."""


class ConflictError(DomainError):
    """Action conflicts with current room/task/request state (HTTP 409)."""


class ValidationDomainError(DomainError):
    """Semantic validation failure (HTTP 422)."""
