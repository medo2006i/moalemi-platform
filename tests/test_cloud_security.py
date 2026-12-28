"""Regression checks for Supabase workspace write permissions."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "supabase" / "migrations"


class CloudSecurityContractTests(unittest.TestCase):
    def test_direct_table_writes_are_revoked(self):
        sql = (MIGRATIONS / "20261228233627_harden_teacher_workspace_writes.sql").read_text()
        self.assertIn("revoke all on table public.teacher_workspaces from anon, authenticated", sql)
        self.assertIn("grant select on table public.teacher_workspaces to authenticated", sql)
        self.assertNotIn("grant select, insert, update", sql.lower())

    def test_rpc_is_definer_with_restricted_search_path(self):
        sql = (MIGRATIONS / "20261228233627_harden_teacher_workspace_writes.sql").read_text()
        self.assertIn("security definer", sql.lower())
        self.assertIn("set search_path = ''", sql.lower())
        self.assertIn("auth.uid()", sql)
        self.assertIn("p_expected_revision is null", sql.lower())
        self.assertIn("grant execute on function public.save_teacher_workspace", sql.lower())
        self.assertIn("from public, anon", sql.lower())

    def test_json_null_and_scalar_items_are_rejected(self):
        sql = (MIGRATIONS / "20261228233732_harden_workspace_json_validation.sql").read_text()
        self.assertIn("is distinct from 'object'", sql.lower())


if __name__ == "__main__":
    unittest.main()
