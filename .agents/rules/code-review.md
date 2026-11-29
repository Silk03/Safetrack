---
description: Enforce code review guidelines
trigger: always_on
---

# Code Review Requirements

For this repository, you must ALWAYS maintain high code quality and review your changes before committing substantial changes or ending phases.

When reviewing changes:
1. Use `code-review-and-quality` to assess correctness, readability, architecture, security, and performance.
2. Ensure accessibility standards (WCAG 2.2 AA) are preserved across all components, especially high contrast and legible typography for elderly-support scenarios.
3. Verify that privacy principles are upheld: no sensitive elderly PII (such as full private addresses or caregiver credentials) is exposed in public-facing routes.
4. Utilize `ocr delegate preview` and `ocr delegate rule` to fetch Alibaba Open Code Review guidelines when analyzing diffs.
