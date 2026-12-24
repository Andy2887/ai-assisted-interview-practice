"""Django test runner that also records each test's status. Injected via PYTHONPATH; no test file changes.

What it prints is left exactly as `manage.py test` prints it.
"""
import json
import os
import unittest

from django.test.runner import DiscoverRunner


class JSONResult(unittest.TextTestResult):
    records = []

    def startTest(self, test):
        self._failed_subtests = False
        super().startTest(test)

    def _record(self, test, status):
        # A module that fails to import shows up as unittest.loader._FailedTest.
        load_error = type(test).__name__ == "_FailedTest"
        test_id = test._testMethodName if load_error else test.id()
        parts = test_id.split(".")
        JSONResult.records.append(
            {
                "id": test_id,
                "name": parts[-1],
                "group": ".".join(parts[:-1]) or test.__class__.__name__,
                "status": "load_error" if load_error else status,
            }
        )

    def addSuccess(self, test):
        super().addSuccess(test)
        if not self._failed_subtests:
            self._record(test, "passed")

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self._record(test, "failed")

    def addError(self, test, err):
        super().addError(test, err)
        self._record(test, "error")

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self._record(test, "skipped")

    def addExpectedFailure(self, test, err):
        super().addExpectedFailure(test, err)
        self._record(test, "passed")

    def addUnexpectedSuccess(self, test):
        super().addUnexpectedSuccess(test)
        self._record(test, "failed")

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self._failed_subtests = True
            self._record(test, "failed" if issubclass(err[0], test.failureException) else "error")


class Runner(DiscoverRunner):
    def get_resultclass(self):
        return JSONResult

    def run_suite(self, suite, **kwargs):
        try:
            return super().run_suite(suite, **kwargs)
        finally:
            with open(os.environ["IDE_RESULT_FILE"], "w") as f:
                json.dump(JSONResult.records, f)
