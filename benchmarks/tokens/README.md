# Test file size: Jest and Maineffect

Compares how much test code it takes to cover the same module, `checkout.js` (163 lines, six imports).

```
node benchmarks/tokens/report.js            # file sizes
node benchmarks/tokens/report.js --mutants  # also adds 33 bugs and checks that each suite catches them
```

## One private function

| Test file | Bytes | Tokens | Bytes vs Jest |
|---|---|---|---|
| Jest, through `placeOrder` | 859 | 254 | |
| Maineffect | 559 | 165 | -35% |
| Jest, function exported for the test | 475 | 147 | -45% |

## The whole module

| Test file | Bytes | Tokens | Bytes vs Jest |
|---|---|---|---|
| Jest, through the public functions | 6,344 | 1,816 | |
| Jest, helpers exported for the tests | 6,681 | 1,931 | +5% |
| Maineffect, real helpers shared | 7,200 | 2,135 | +13% |
| Maineffect, every function isolated | 7,930 | 2,297 | +25% |

Each of these four suites catches all 33 bugs.

## Reading the numbers

- Maineffect saves code when testing a private function, because there are no unrelated imports to mock and nothing to export.
- It costs code when testing a function that calls many helpers, because every helper and module constant has to be provided.
- This is one module, and the same author wrote all the tests. Other code will give other numbers.
- Tokens are counted with the `o200k_base` tokenizer. Other models split text differently.
