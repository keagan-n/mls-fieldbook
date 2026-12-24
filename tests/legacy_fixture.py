"""Test the old form assignment algorithm without loading retired lesson text."""

from tools.content import compile_content, assemble

REF = ["Format fixture, test edition · PDF p. 1"]


def load(folder):
    index = compile_content()["history"]
    if folder == "lessons":
        return [
            dict(
                t,
                objective="Test",
                sources=REF,
                sections=[
                    dict(title="Title", body="Test") for _ in range(t["sectionCount"])
                ],
                example=dict(prompt="Test A " + t["id"], solution="Test"),
                recall=dict(prompt="Test B " + t["id"], solution="Test"),
                walkthrough=dict(prompt="Test C " + t["id"], steps=["A", "B", "C"]),
            )
            for t in index["topics"]
        ]
    subjects = {t["id"]: t["area"] for t in index["topics"]}
    pool = {
        "practice": "study",
        "questions": "exam",
        "amt": "amt",
        "checkpoints": "checkpoint",
    }[folder]
    rows = []
    for q in index["cases"]:
        if q["pool"] != pool:
            continue
        row = dict(
            q,
            area=subjects[q["lessonId"]],
            topic="Test",
            stem="Fixture " + q["id"],
            options=["One", "Two", "Three", "Four"],
            why=["Explanation " + str(i) for i in range(4)],
            sources=REF,
        )
        row.pop("formGroup", None)
        if row.pop("hadTable", False):
            row["table"] = [["One", "Two"], ["A", "B"]]
        rows.append(row)
    return rows


def legacy_fixture():
    return assemble(
        *(load(k) for k in ("questions", "practice", "lessons", "checkpoints", "amt"))
    )
