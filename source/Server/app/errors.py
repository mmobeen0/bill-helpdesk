"""Errors that map to the API error shape `{code, message}`."""


class AppError(Exception):
    """An expected failure with a stable code and HTTP status."""

    code = "internal_error"
    status_code = 500

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class UnsupportedFileError(AppError):
    """The upload is not an accepted image or PDF."""

    code = "unsupported_file"
    status_code = 415


class FileTooLargeError(AppError):
    """The upload exceeds the size or page limit."""

    code = "file_too_large"
    status_code = 413


class UnreadableBillError(AppError):
    """No bill could be read from the file."""

    code = "unreadable_bill"
    status_code = 422


class NotFoundError(AppError):
    """The requested item does not exist."""

    code = "not_found"
    status_code = 404


class ConflictError(AppError):
    """The request cannot run in the current state."""

    code = "conflict"
    status_code = 409


class MissingApiKeyError(AppError):
    """No Gemini API key is configured."""

    code = "missing_api_key"
    status_code = 503


class OcrError(AppError):
    """The local OCR model failed."""

    code = "ocr_error"
    status_code = 500


class ModelError(AppError):
    """Gemini returned an error or unusable output."""

    code = "model_error"
    status_code = 502


class RateLimitError(AppError):
    """The Gemini quota is exhausted."""

    code = "rate_limited"
    status_code = 429
