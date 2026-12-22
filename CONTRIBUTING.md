# Contributing to MLS Fieldbook

Read the [product goals](PRODUCT.md) and [architecture](docs/architecture.md).
Follow the [local setup](docs/development.md) and [test matrix](docs/testing.md).
The repository is public. The owner has granted no open-source license for
the software or study content. Discuss redistribution and content permissions
with the owner. See the [review status](docs/public-review.md).

## Making a change

1. Describe the user-visible problem, affected platform and expected behavior.
   For a content issue, use a lesson title or case ID and a public reference.
   Keep learner data, private course materials and signing information out of reports.
2. Reproduce the issue with synthetic data. Add a regression test where feasible.
   Keep code moves, behavior changes and editorial revisions easy to review.
3. Use strict TypeScript and existing domain operations. Follow [design guidance](DESIGN.md)
   for UI changes and [editorial guidance](docs/content.md) for original study material.
4. Run the relevant checks. In the pull request, include before/after evidence,
   supported backup behavior, tested platforms and remaining gaps. Use a disposable
   profile for screenshots and exports.

Changes to the desktop archive or updater require the [native checks](desktop/README.md).
Release preparation follows the [maintainer procedure](docs/updates.md).
