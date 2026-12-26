"""Access to the objects created at startup."""

from typing import Annotated

from fastapi import Depends, Request

from app.container import Services
from app.services.jobs import Jobs


def _services(request: Request) -> Services:
    return request.app.state.services


def _jobs(request: Request) -> Jobs:
    return request.app.state.jobs


ServicesDep = Annotated[Services, Depends(_services)]
JobsDep = Annotated[Jobs, Depends(_jobs)]
