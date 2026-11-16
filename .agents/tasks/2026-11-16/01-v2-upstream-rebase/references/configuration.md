# Fork configuration ledger

The comprehensive read-only audit is running separately. Apply its accepted
findings after rebase. Cover release/update/download repositories, desktop feeds,
installers, package publishing, container images, CI/branch defaults, deployment
identities, hosted/auth/catalog defaults, telemetry/billing and user-facing docs.

| Surface                                              | Decision                                         | State         |
| ---------------------------------------------------- | ------------------------------------------------ | ------------- |
| Binary download/release source                       | Default to github.com/ashutoshpw/executor        | Pending       |
| Existing override variables                          | Preserve supported override behavior             | Pending       |
| Upstream dependencies and official catalogs          | Retain when intentional                          | Pending       |
| Upstream authorship and source attribution           | Retain                                           | Pending       |
| Domains, service accounts and deployment credentials | Use evidenced fork settings; never invent values | Audit pending |

Record paths, old/new values, intentional retained references, unresolved inputs
and verification evidence here when the audit is accepted.
