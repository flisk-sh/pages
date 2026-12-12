# How many days should you sample from each weather station?

A fictional weather archive contains daily readings from three stations. A coastal station has 90 complete days, an inland station has 60 and a hill station has 30. You can check 24 records by hand.

Would you choose eight from each station? Decide what you want to estimate first.

## Estimate a mean across the 180 records

Each record should have the same chance of selection. The sampling fraction is 24/180, or 2/15. Multiply that fraction by the number of complete days at each station.

| Station | Days available | Days to select |
| --- | ---: | ---: |
| Coastal | 90 | 12 |
| Inland | 60 | 8 |
| Hill | 30 | 4 |

Number the records within each station. Select distinct numbers at random without replacement within each group. Check that 12 + 8 + 4 = 24. Each hill record has probability 4/30 of being chosen, the same as 12/90 for a coastal record.

## What changes if you choose eight from each?

Suppose the sample means are 12°C at the coast, 9°C inland and 6°C on the hill. With eight from each, the ordinary sample mean is 9°C. It gives each station equal weight.

To estimate the mean across all recorded days, use the original station weights. The result is (90 × 12 + 60 × 9 + 30 × 6) / 180 = 10°C. The warmest station contributes half of the records. Giving it a third of the weight pulls the answer down.

Neither calculation tells you the temperatures on days with missing readings. If a sensor failed in cold weather, the available days could give too high an estimate of the full period's mean.

For the weather variables and exam context, see the [large data set guide](https://alevelmathshelp.com/guides/a-level-maths-large-data-set/) at A-Level Maths Help, published by Latimer Tuition Ltd. The numbers in this exercise are invented for practice.