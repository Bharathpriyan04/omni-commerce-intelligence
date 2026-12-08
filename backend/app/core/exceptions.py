"""Domain-specific exceptions mapped to sanitized HTTP error responses."""

from __future__ import annotations


class AppError(Exception):
    """Base application error."""

    def __init__(self, message: str, error_code: str = "app_error", status_code: int = 500) -> None:
        super().__init__(message)
        self.message = message
        self.error_code = error_code
        self.status_code = status_code


class DomainValidationError(AppError):
    def __init__(self, message: str) -> None:
        super().__init__(message=message, error_code="invalid_parameters", status_code=400)


class ResourceNotFoundError(AppError):
    def __init__(self, message: str) -> None:
        super().__init__(message=message, error_code="not_found", status_code=404)


class DatabaseUnavailableError(AppError):
    def __init__(self, message: str = "Database service is temporarily unavailable.") -> None:
        super().__init__(message=message, error_code="database_unavailable", status_code=503)


class ModelArtifactError(AppError):
    def __init__(self, message: str = "Requested ML model artifact is unavailable or invalid.") -> None:
        super().__init__(message=message, error_code="model_unavailable", status_code=503)
