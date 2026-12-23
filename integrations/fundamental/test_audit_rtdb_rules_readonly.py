import json
import unittest
from audit_rtdb_rules_readonly import audit
class RuleAudit(unittest.TestCase):
    def test_secure_disjoint_paths_privacy(self):
        a=audit({"rules":{".read":False,".write":"false","optionsTracker":{".read":"auth.uid === 'PRIVATE_OWNER_ID'"},"users":{"$uid":{".write":"auth.uid === $uid"}}}})
        self.assertEqual(a["assessment"],"NO_RELEVANT_CLIENT_GRANT_VISIBLE_IN_RETURNED_RULE_TREE")
        self.assertNotIn("PRIVATE_OWNER_ID",json.dumps(a))
    def test_ancestor_grant_not_overridden(self):
        a=audit({"rules":{".write":True,"_dpCapitalServer":{".write":False,"secEdgarGateV1":{".write":False}}}})
        self.assertEqual(a["assessment"],"UNSAFE_LITERAL_CLIENT_GRANT")
    def test_wildcard_and_descendant_grant_seen(self):
        a=audit({"rules":{"$privateUid":{"secEdgarGateV1":{"token":{".write":True}}}}})
        self.assertEqual(a["assessment"],"UNSAFE_LITERAL_CLIENT_GRANT")
        self.assertNotIn("privateUid",json.dumps(a))
    def test_conditional_redaction(self):
        a=audit({"rules":{".write":"auth.uid === 'secret-user-identifier'","_dpCapitalServer":{"secEdgarGateV1":{"SECRET_NODE":{".write":"auth.token.secretField"}}}}})
        self.assertEqual(a["assessment"],"REVIEW_REQUIRED")
        for private in ("secret-user-identifier","SECRET_NODE","secretField"):self.assertNotIn(private,json.dumps(a))
    def test_deep_or_many_nodes_never_pass_if_truncated(self):
        a=audit({"rules":{"_dpCapitalServer":{"secEdgarGateV1":{str(i):{} for i in range(150)}}}})
        self.assertTrue(a["truncated"]);self.assertEqual(a["assessment"],"REVIEW_REQUIRED")
if __name__=="__main__":unittest.main()
