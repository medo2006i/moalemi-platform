# Security hardening — 29 December 2026

- Removed direct INSERT/UPDATE privileges on `public.teacher_workspaces`.
- Kept authenticated reads scoped by the existing owner-only RLS policy.
- Restricted writes to the validated `save_teacher_workspace` RPC using SECURITY DEFINER, an empty search_path, and `auth.uid()`.
- Added payload size and record limits, required IDs/names, unique IDs, optimistic revision checks, and strict JSON object validation.
- Added regression tests for the SQL security contract.

The matching migrations have been applied to the Supabase project. Local test results: 7/7 Python tests passed; JavaScript syntax checks passed; Python compilation passed.
