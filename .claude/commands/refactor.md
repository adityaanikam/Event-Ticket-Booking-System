REFACTOR step. Focus (optional): $ARGUMENTS

1. Look at the code and tests touched in the last cycle: duplication, naming, long functions,
   logic in the wrong layer, test setup that could be shared fixtures.
2. Propose the changes as a short list first. If nothing is worth changing, say so and stop.
3. After I agree, apply them without changing behaviour. Do not edit test assertions.
4. Run the whole suite and show the summary.
5. STOP. Suggest a commit message starting with `refactor(<area>): `.
