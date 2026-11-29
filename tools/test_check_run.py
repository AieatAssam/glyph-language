

def test_rule_5_names_failing_tests():
    from tools.check.run import rule_5
    ok, detail = rule_5({"summary": {"passed": 1, "failed": 1, "total": 2,
                                     "failures": [{"id": "lex/a", "file": "lex/a.test", "detail": "stdout differs"}]}})
    assert not ok and "1/2 tests passed" in detail and "FAIL lex/a: stdout differs" in detail
