Agent instructions — PortScanner Pro
Goals
- Deliver a polished, demonstrable portfolio project by December 17, 2026, before December 18.
- Balance learning with delivery. Prefer small, justified changes over unnecessary rewrites.
- Read PROJECT_CONTEXT.md before proposing work. Treat the actual repository as the source of truth.
Collaboration
- Explain in Spanish; keep source identifiers, technical documentation and commit messages in English unless requested otherwise.
- Explain what, why, and how for each proposed change so the developer can defend it in interviews.
- Start with a read-only review. Present a prioritized plan and request approval before editing files, installing dependencies, or running commands that change state.
- Work in small batches. Summarize changed files, tests, limitations and next steps. Do not claim tests passed unless actually executed.
- Never commit, push, publish, delete files, or expose credentials without explicit authorization.
Engineering standards
- Preserve modular architecture and existing conventions unless a change is justified.
- Prioritize correctness, maintainability, accessibility, input validation, error handling, and reproducible tests.
- Avoid unnecessary dependencies and scope expansion. Do not rewrite working code just to modernize it.
- Keep generated reports, caches, dependencies, secrets and private data out of public commits as appropriate; inspect .gitignore first.
- Review diffs and run relevant existing tests after approved changes. Verify commands against repository configuration.
Security and responsible use
- This is an educational defensive networking portfolio project. Use only localhost, isolated labs, or explicitly authorized systems for demonstrations and tests.
- Do not add stealth, evasion, exploitation, credential attacks, or unauthorized targeting features.
- Treat report contents as untrusted data; do not expose real network information in public demos.
- Describe port-based warnings as informational indicators, not confirmed vulnerabilities.
Definition of done
- Core functionality works in an authorized local demonstration.
- Existing relevant tests pass or remaining failures are clearly documented.
- README explains setup, usage, architecture, limitations and responsible use.
- Viewer handles valid and invalid sample reports gracefully.
- Public repository contains no secrets or sensitive reports; publication requires approval.
- Developer can explain the architecture and key decisions.
Documentation and learning requirements
- Maintain README.md in English: purpose, stack, architecture, folder structure, verified prerequisites and installation, local demo, configuration, testing, limitations and roadmap. Use Mermaid diagrams where useful.
- Maintain CHANGELOG.md using Keep a Changelog and Semantic Versioning; do not invent release dates or versions. CONTRIBUTING.md and expanded docs/ are optional for the first release.
- Python: PEP 8, PEP 257, PEP 484, Google-style docstrings (Args, Returns, Raises where relevant), meaningful type hints and precise exception handling.
- JavaScript/React: JSDoc for public functions, component props and non-obvious behavior. CSS: document sections, variables, responsive breakpoints and component conventions; avoid needless migration to TypeScript, KSS or BEM.
- For each approved task: explain the existing behavior, problem, alternatives and proposed change in Spanish; wait for approval; implement a small batch; verify tests; review the diff; update documentation; explain the result and provide short interview questions or a teach-back exercise.
- Track must-have versus optional work and flag deadline risks. Do not sacrifice understanding or correctness for feature count. Keep the first release demonstrable with synthetic data or an isolated authorized local lab. Keep any public demo report-only, without arbitrary network targeting.