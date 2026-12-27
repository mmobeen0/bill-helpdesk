"""Generate the CSV files: `uv run python -m app.cli generate`."""

import argparse
import logging
import sys
from pathlib import Path

from app.config import get_settings
from app.container import build_services
from app.errors import AppError
from app.services.batch import Level


def main(arguments: list[str] | None = None) -> int:
    """Run the requested levels and return the exit code."""
    parser = argparse.ArgumentParser(prog="app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    generate = commands.add_parser("generate", help="write level1.csv and level2.csv")
    generate.add_argument("--level", choices=["1", "2", "all"], default="all")
    generate.add_argument("--bills", type=Path, help="folder of bills")
    options = parser.parse_args(arguments)

    logging.basicConfig(level=logging.WARNING)
    services = build_services(get_settings())
    levels: list[Level] = []
    if options.level in {"1", "all"}:
        levels.append("level1")
    if options.level in {"2", "all"}:
        levels.append("level2")

    failed = False
    for level in levels:
        try:
            result = services.batch.run(
                level,
                options.bills,
                lambda done, total, name=level: print(
                    f"{name}: {done}/{total}", flush=True
                ),
            )
        except AppError as error:
            print(f"{level} failed: {error.message}", file=sys.stderr)
            return 1
        for bill_id, message in result.failed.items():
            print(f"{level} {bill_id}: {message}", file=sys.stderr)
        print(f"{level} written to {result.output}")
        failed = failed or bool(result.failed)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
