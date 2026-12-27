"""Answer customer questions from one bill."""

import json
from pathlib import Path

from pydantic import BaseModel

from app.errors import ModelError
from app.schemas.bill import BillRecord
from app.services.facts import compute_facts
from app.services.llm import GeminiGateway

PROMPTS = Path(__file__).resolve().parent.parent / "prompts"


class Answer(BaseModel):
    """One answered question."""

    question_id: str
    answer: str


class Answers(BaseModel):
    """Structured output for a set of questions."""

    answers: list[Answer]


class Draft(BaseModel):
    """Structured output for a customer reply."""

    message: str


def answer_questions(
    llm: GeminiGateway,
    record: BillRecord,
    ocr_text: str,
    images: list[Path],
    questions: dict[str, str],
) -> dict[str, str]:
    """Answer all questions about a bill in one request."""
    prompt = "\n\n".join(
        [
            f"<bill_text>\n{ocr_text}\n</bill_text>",
            f"<extracted_values>\n{record.model_dump_json()}\n</extracted_values>",
            f"<computed_figures>\n{json.dumps(compute_facts(record))}\n"
            "</computed_figures>",
            f"<questions>\n{json.dumps(questions, ensure_ascii=False)}\n</questions>",
        ]
    )
    instructions = (PROMPTS / "answer.md").read_text(encoding="utf-8")
    result = llm.generate(Answers, instructions, prompt, images)
    answers = {
        item.question_id: item.answer.strip()
        for item in result.answers
        if item.question_id in questions and item.answer.strip()
    }
    if missing := sorted(set(questions) - set(answers)):
        raise ModelError(f"Gemini left questions unanswered: {', '.join(missing)}")
    return answers


def draft_reply(llm: GeminiGateway, question: str, answer: str) -> str:
    """Write a polite message staff can edit and send."""
    instructions = (PROMPTS / "draft.md").read_text(encoding="utf-8")
    prompt = json.dumps({"question": question, "answer": answer}, ensure_ascii=False)
    return llm.generate(Draft, instructions, prompt).message.strip()
