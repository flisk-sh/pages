# When do two linear functions commute?

Write f(x) = 2x + 3 and g(x) = 4x + b. Which value of b makes the order irrelevant for every input?

## Start with the two routes

- Apply g first. Doubling its output and adding 3 gives 8x + 2b + 3.
- Apply f first. Multiplying its output by 4 and adding b gives 8x + 12 + b.

Both routes have the same coefficient of x. The outputs agree exactly when 2b + 3 = 12 + b, which gives **b = 9**.

## A different way to see the answer

The first function fixes −3 because 2 × (−3) + 3 = −3. Think of f as doubling the distance from −3 on a number line. If g quadruples the distance from that same point, the two operations can be done in either order.

To quadruple the signed distance, start with x + 3, multiply by 4, then subtract 3. The result is 4x + 9. This explains why the two routes both give 8x + 21.

## Try it

Keep f but replace g by h(x) = 5x + c. Work out c before reading on.

The fixed point test gives −15 + c = −3, hence c = 12. Check the compositions. Both give 10x + 27. This argument used linear functions with a common fixed point. For arbitrary functions, agreement at one input does not establish agreement everywhere.

[More practice with the order of composite functions](https://gcsefurthermathstutor.com/guides/composite-functions/)
