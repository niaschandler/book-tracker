---
name: Dependency compatibility
description: Constraints when resolving blocked development dependencies in the imported workspace.
---

Keep package-firewall protections enabled. When a parent package cannot remove a blocked dependency, use only a narrowly scoped override that preserves the dependency's module interface.

**Why:** A newer major release can install successfully but remove the default export its parent imports; successful installation and application typechecking do not prove development tooling can start.

**How to apply:** Check the affected tool's CLI directly after dependency changes, in addition to application checks. Avoid broad dependency upgrades unrelated to getting the imported project running.
