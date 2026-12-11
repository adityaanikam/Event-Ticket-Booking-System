RED step. Behaviour to specify: $ARGUMENTS

1. Say which requirement ID in docs/requirements.md this behaviour covers. Start the test name with that ID.
2. Write the smallest test (or tests) that specify ONLY this behaviour.
   Domain rules go in tests/unit. HTTP and database behaviour go in tests/integration.
   Multi-connection tests go in tests/concurrency and use the committed_db fixture.
   For a rejection, also check that the state did not change.
3. Run the tests and show me the failing output.
4. Check the failure is a BUSINESS failure: a wrong status code, error code or value.
   If it fails with ImportError, AttributeError, a missing fixture or a database/connection error, it is not
   a valid RED yet: add only the minimal stub needed (an empty function or route) and run it again.
   Tell me if you added a stub.
5. In one line: the expected value vs. the actual value.
6. STOP. Write no production logic. Suggest a commit message starting with `test(<area>): `.
