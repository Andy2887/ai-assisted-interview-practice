"""Django test runner that records one JSON entry per test. Injected via PYTHONPATH; no test file changes."""
import json
import os
import time
import unittest

from django.test.runner import DiscoverRunner


class JSONResult(unittest.TextTestResult):
    records = []

    def startTest(self, test):
        self._started = time.perf_counter()
        self._failed_subtests = False
        super().startTest(test)

    def _record(self, test, status, output=""):
        # A module that fails to import shows up as unittest.loader._FailedTest.
        load_error = type(test).__name__ == "_FailedTest"
        test_id = test._testMethodName if load_error else test.id()
        parts = test_id.split(".")
        started = getattr(self, "_started", None)
        JSONResult.records.append(
            {
                "id": test_id,
                "name": parts[-1],
                "group": ".".join(parts[:-1]) or test.__class__.__name__,
                "status": "load_error" if load_error else status,
                "output": output[-20000:],
                "seconds": round(time.perf_counter() - started, 3) if started else 0,
            }
        )

    def addSuccess(self, test):
        super().addSuccess(test)
        if not self._failed_subtests:
            self._record(test, "passed")

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self._record(test, "failed", self.failures[-1][1])

    def addError(self, test, err):
        super().addError(test, err)
        self._record(test, "error", self.errors[-1][1])

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self._record(test, "skipped", reason)

    def addExpectedFailure(self, test, err):
        super().addExpectedFailure(test, err)
        self._record(test, "passed")

    def addUnexpectedSuccess(self, test):
        super().addUnexpectedSuccess(test)
        self._record(test, "failed", "Unexpected success")

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self._failed_subtests = True
            failed = issubclass(err[0], test.failureException)
            bucket = self.failures if failed else self.errors
            self._record(test, "failed" if failed else "error", f"{subtest}\n{bucket[-1][1]}")


class Runner(DiscoverRunner):
    def get_resultclass(self):
        return JSONResult

    def get_test_runner_kwargs(self):
        # buffer=True attaches each failing test's stdout/stderr to its own output.
        return super().get_test_runner_kwargs() | {"buffer": True}

    def run_suite(self, suite, **kwargs):
        try:
            return super().run_suite(suite, **kwargs)
        finally:
            with open(os.environ["IDE_RESULT_FILE"], "w") as f:
                json.dump(JSONResult.records, f)
