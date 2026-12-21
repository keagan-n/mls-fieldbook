# Public release review

**Public study preview.** This independent tool is available through GitHub Releases. Source, previously published tags, historical release assets and educational content are visible. The project has no open-source license. Third-party components retain their own notices. Neither exam organization endorses the app.

The checks below describe continuing release work. Publication does not establish clinical validation, a right to redistribute third-party material or equivalence to a live exam. When reporting a content issue, give the app version, lesson title or case identifier, and a public reference. Omit personal information, learner backups and private course materials.

## Scope of the review

The source contains the full authored case bank, keys, explanations, reference targets and lessons. The packaged app also contains this material. The source PDFs and private research notes are excluded from the release. Excluding the files alone does not settle permissions for the study text, tables or illustrations.

- [ ] **Content and rights.** Check the origin of every lesson, stem, explanation, practice dataset, table, reference target, image and icon. Document terms or permission where appropriate. Replace material whose reuse is unresolved. Check the exam names, any marks and the description of independence. Keep the source inventory and any correspondence private.
- [ ] **Clinical and editorial review.** Have qualified MLS reviewers solve cases independently, starting with Chemistry, Hematology and Blood banking. Record the case ID, reviewer, source revision, decision, correction and recheck. Use the [authoring checklist](content.md). Verify the anticoagulant, transfusion, eligibility, assay and reporting examples against current sources and the intended jurisdiction.
- [ ] **Assessment quality.** Recheck the [exam mappings](exam-guides.md). Pilot unseen cases and delayed checks. Look for ambiguous keys, distractors that nobody chooses, answer-length cues and clues from earlier questions. Report observed performance separately from exam predictions.
- [ ] **History and privacy.** Review every branch, tag, commit identity, large file, old installer, release note, discussion, issue, attachment, workflow log and screenshot. Check for credentials, private links, learner notes, patient data and personal paths. Review [GitHub visibility changes](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) and [release access](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) before any change.
- [ ] **Licensing.** Review terms before proposing any wider reuse or a license for code or educational content. Review [GitHub’s licensing guidance](https://docs.github.com/en/repositories/creating-and-managing-repositories/licensing-a-repository) and update [third-party notices](../THIRD_PARTY_NOTICES.txt). Review the terms of any proposed assets before including them.
- [ ] **Installation and updates.** Test the actual downloads on a clean Windows x64 account, a physical Intel Mac and Apple silicon. Include an upgrade, export, restore, timer expiry, removal and reinstall. Follow the [update and signing procedure](updates.md) and keep the private key outside the project. Plan Windows signing, Apple Developer ID signing and notarization before broader distribution.
- [ ] **Engineering.** Rebuild from a fresh checkout. Run the test suite and [desktop checks](../desktop/README.md), review dependency advisories, verify allowed external links and inspect the complete archive manifest. Confirm installers match the checksums on the selected release. Exercise keyboard navigation, screen readers, zoom and small windows.

## Release decision

Record the exact commit, asset hashes, supported systems, review owners, sign-offs and outstanding limitations. The repository owner requested public visibility. The initial publication check found no private source PDFs, learner profiles or signing secrets in the tracked history. Repeat that review for every release.
