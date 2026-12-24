# Phase 4 resumable status

**Research release candidate 2 locked; production not deployed.**

- Current production rollback `cfd94a894113f879f390e5ab47fd94e3e2fc0492` (build `20261224.075442.812`, 11 public asset matches).
- Phase3 baseline `9e1e30430e9832a326c74c6ed5cbf5dec9fa9325`.
- Preliminary Phase4 runtime `34a8115887ee23f4e61b11b32494658e27359a64` (tree `bf3386049c42376685a99df43b51e8c98b1093ed`, build `20261224.142531.419`). Exact offline checks exposed inherited portfolio timing race; preserve this checkpoint and unfavorable results.
- Corrected final Phase4 public runtime `41f810a92c0994fb820035e1497206e066b90542` (tree `d860647a484810578775a331517e483fa15da0da`, build `20261224.143550.415`, fingerprint `421c91c7a0910d8a9e479fd2b9e401b88c843f46e9782dcad1cc222da9852f21`). Local exact tested commit `c67ec2482f5706aff3fa8b27672b555b71e9fc62`; public tree matches exactly.
- Provider and chart patches independently reviewed; no accepted FI experiment, engine or SEC history change. Additional same-UID portfolio reset uses existing identity logic; fixes a reproduced selection race without extra requests. See provider-scope/README.md and individual failure/control evidence. Original 8/8 +3/3 controlled timing interleavings +4/4 extra controls passed in separate isolated correction prior to final lock. Final exact-tree validation underway.
- Pending integrated matched market replay and FI matrices, final independent regression audit and consolidated native/live validation. Native Edge/Safari/Dock and real provider/account gates remain unavailable. Conditional deployment authorization is not a waiver. No holdout, account login, backend change, paid calls or public production update.
