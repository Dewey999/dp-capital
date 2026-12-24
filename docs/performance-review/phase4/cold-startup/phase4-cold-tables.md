# Matched startup and quiet cold/cached ticker comparison

36/36 browser trials completed. All attempts preserved. Each paired unit is one fresh browser process/page block, not the individual stage records. No profile measurements pooled.

Failed attempts: []

Complete all-arm blocks: 6. Partial successful pages are retained but not reused for paired CIs. All medians below use each arm from complete blocks unless explicitly noted.

### Functional witnesses

Exact final selected UI signatures: 90/90 matched comparisons, across complete blocks.
Each valid page independently asserted disjoint synthetic ticker, rows, volumes, quote, worker live basis, and verified reference label.
- main: startup provider route count ranges {'claude-connect': [1, 1], 'finn-crypto': [0, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}; selected symbol event counts {'finn-earnings': [2, 2], 'finn-quotes': [2, 2], 'finn-search': [2, 2], 'finn-valuation': [2, 2], 'intraday': [3, 3], 'market': [3, 3]}
- p1: startup provider route count ranges {'claude-connect': [1, 1], 'finn-crypto': [0, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}; selected symbol event counts {'finn-earnings': [2, 2], 'finn-quotes': [2, 2], 'finn-search': [2, 2], 'finn-valuation': [2, 2], 'intraday': [3, 3], 'market': [2, 2]}
- p2: startup provider route count ranges {'claude-connect': [1, 1], 'finn-crypto': [0, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}; selected symbol event counts {'finn-earnings': [2, 2], 'finn-quotes': [2, 2], 'finn-search': [2, 2], 'finn-valuation': [2, 2], 'intraday': [3, 3], 'market': [2, 2]}
- p3: startup provider route count ranges {'claude-connect': [1, 1], 'finn-crypto': [0, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}; selected symbol event counts {'finn-earnings': [2, 2], 'finn-quotes': [2, 2], 'finn-search': [2, 2], 'finn-valuation': [2, 2], 'intraday': [3, 3], 'market': [2, 2]}
- p3a: startup provider route count ranges {'claude-connect': [1, 1], 'finn-crypto': [0, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}; selected symbol event counts {'finn-earnings': [2, 2], 'finn-quotes': [2, 2], 'finn-search': [2, 2], 'finn-valuation': [2, 2], 'intraday': [3, 3], 'market': [2, 2]}
- p3b: startup provider route count ranges {'claude-connect': [1, 1], 'finn-crypto': [0, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}; selected symbol event counts {'finn-earnings': [2, 2], 'finn-quotes': [2, 2], 'finn-search': [2, 2], 'finn-valuation': [2, 2], 'intraday': [3, 3], 'market': [2, 2]}

### Startup timing (ms, median)

|Metric|main|p1|p2|p3|p3a|p3b|P3−P2 paired median, 95% descriptive block bootstrap|P3 vs P2 p50 change|P3−main paired|P3 vs main p50 change|P3a−P3b identical-byte paired|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|dashboard-ready|858.0|798.7|780.8|1071.7|769.5|884.3|217.0 [-166.6, 473.1] (n=6)|+37.3%|181.6 [-396.6, 573.9] (n=6)|+24.9%|-41.3 [-569.9, 394.1] (n=6)|
|alpaca-ready|1414.3|1505.7|1071.3|1428.8|1292.9|1293.7|145.8 [-422.7, 768.6] (n=6)|+33.4%|32.2 [-554.0, 660.8] (n=6)|+1.0%|77.2 [-812.2, 710.8] (n=6)|
|finn-ready|1315.5|1288.5|1048.6|1396.8|1245.5|1274.5|149.5 [-442.2, 706.9] (n=6)|+33.2%|144.2 [-507.9, 587.8] (n=6)|+6.2%|57.5 [-823.1, 639.7] (n=6)|
|claude-ready|1415.1|1506.9|1075.9|1433.2|1294.1|1296.7|143.0 [-427.2, 771.3] (n=6)|+33.2%|36.8 [-557.0, 662.0] (n=6)|+1.3%|76.2 [-811.8, 711.7] (n=6)|
|auth-identity-event|703.9|548.9|707.4|841.8|636.0|673.0|106.7 [-263.2, 443.4] (n=6)|+19.0%|226.2 [-259.8, 486.9] (n=6)|+19.6%|30.3 [-390.2, 370.2] (n=6)|
|dom-content-loaded|897.3|748.0|728.3|1061.1|627.7|767.0|257.0 [-233.2, 517.8] (n=6)|+45.7%|173.3 [-607.7, 581.3] (n=6)|+18.2%|51.9 [-653.4, 491.4] (n=6)|
|load-event|1088.9|1389.0|915.8|1269.0|873.9|917.1|38.2 [-623.6, 701.8] (n=6)|+38.6%|116.1 [-1022.0, 609.9] (n=6)|+16.5%|296.2 [-1059.6, 866.2] (n=6)|
|Auth callback wait (80ms configured)|117.4|111.9|92.4|180.8|101.5|89.7|41.9 [11.8, 131.2] (n=6)|+95.7%|31.7 [-17.3, 124.5] (n=6)|+54.0%|4.2 [-62.6, 75.1] (n=6)|
|Initial database callback wait (20ms configured)|65.9|133.8|50.5|102.9|70.7|118.2|43.1 [-63.5, 153.4] (n=6)|+103.6%|29.6 [-82.2, 109.3] (n=6)|+56.0%|-48.4 [-117.7, 76.8] (n=6)|
|Initial database callback → dashboard-ready|93.2|116.3|45.2|63.9|66.1|67.7|24.8 [5.8, 73.4] (n=6)|+41.2%|-5.5 [-202.4, 57.4] (n=6)|-31.4%|1.0 [-184.6, 44.6] (n=6)|
|Vault fetch start|713.0|564.4|715.4|852.3|652.2|688.5|105.9 [-263.1, 448.8] (n=6)|+19.1%|221.2 [-254.5, 492.5] (n=6)|+19.5%|28.2 [-409.8, 357.7] (n=6)|
|Vault configured wait + timer delivery|196.1|254.0|113.4|240.4|163.7|191.5|70.0 [-14.1, 174.0] (n=6)|+112.0%|8.3 [-220.2, 89.4] (n=6)|+22.6%|-22.0 [-270.2, 56.6] (n=6)|
|Vault dispatch → response|118.5|180.7|80.9|96.7|144.9|85.5|0.4 [-261.7, 84.9] (n=6)|+19.4%|-11.5 [-106.9, 23.6] (n=6)|-18.5%|86.5 [-57.4, 230.0] (n=6)|
|Vault response → JSON completed|5.6|16.6|6.7|3.9|3.9|12.2|-4.9 [-78.2, 11.4] (n=6)|-41.4%|-1.7 [-44.5, 10.2] (n=6)|-31.0%|-8.5 [-12.5, 1.3] (n=6)|
|Vault JSON completed → Alpaca verification fetch start|29.0|47.1|22.5|33.0|24.3|36.6|11.1 [-9.2, 51.6] (n=6)|+46.3%|8.0 [-7.1, 35.7] (n=6)|+14.0%|-12.8 [-35.2, 0.1] (n=6)|
|Alpaca configured wait + timer delivery|108.9|84.5|86.3|85.1|89.3|103.8|1.1 [-36.2, 18.1] (n=6)|-1.4%|-25.3 [-58.0, 18.7] (n=6)|-21.9%|-12.6 [-37.3, 64.8] (n=6)|
|Alpaca dispatch → response|92.8|145.4|69.4|76.7|150.3|86.1|16.0 [-68.7, 215.8] (n=6)|+10.6%|-19.9 [-161.2, 142.9] (n=6)|-17.3%|-20.5 [-72.6, 78.7] (n=6)|
|Alpaca response → JSON completed|31.1|47.2|22.7|24.8|21.2|26.0|-0.1 [-41.0, 58.9] (n=6)|+9.0%|-9.2 [-38.1, 47.2] (n=6)|-20.3%|-1.2 [-44.5, 83.8] (n=6)|
|Alpaca JSON completed → ready observed|1.5|0.4|0.8|1.1|0.5|0.6|0.3 [-2.6, 3.0] (n=6)|+23.5%|0.1 [-1.1, 0.7] (n=6)|-32.3%|-0.1 [-2.0, 7.3] (n=6)|
|Startup main task time (CDP ms)|1455.1|1219.0|906.0|1200.5|1054.1|1128.6|86.5 [-349.8, 693.1] (n=6)|+32.5%|-39.1 [-507.1, 393.2] (n=6)|-17.5%|-8.2 [-709.8, 469.4] (n=6)|
|Startup script duration (CDP ms)|241.8|214.4|236.6|327.2|199.3|263.3|75.7 [-25.6, 171.8] (n=6)|+38.3%|60.1 [-51.1, 180.6] (n=6)|+35.3%|-91.4 [-144.9, 68.9] (n=6)|
|Startup layout duration (CDP ms)|180.8|159.5|202.3|160.6|110.5|149.1|-41.0 [-142.1, 147.0] (n=6)|-20.6%|22.7 [-355.1, 176.9] (n=6)|-11.2%|-4.8 [-290.0, 127.6] (n=6)|
|Startup style recalc duration (CDP ms)|142.4|151.7|88.3|127.2|106.1|116.0|21.7 [-38.6, 139.4] (n=6)|+43.9%|-10.2 [-103.7, 87.0] (n=6)|-10.7%|-12.4 [-82.3, 77.4] (n=6)|
|Startup longtask count|4.5|3.5|3.0|3.5|3.0|3.5|1.5 [-2.5, 2.0] (n=6)|+16.7%|-0.5 [-1.0, 1.5] (n=6)|-22.2%|0.5 [-3.5, 1.5] (n=6)|
|Startup largest observed longtask (ms)|155.5|144.0|108.5|128.0|95.5|107.0|-10.0 [-52.0, 107.5] (n=6)|+18.0%|1.0 [-112.5, 78.5] (n=6)|-17.7%|-21.5 [-184.5, 101.0] (n=6)|
|Startup long-animation-frame count|8.0|8.5|6.0|8.0|8.0|6.5|1.0 [-3.0, 6.5] (n=6)|+33.3%|-0.5 [-5.0, 3.5] (n=6)|+0.0%|2.5 [-3.0, 4.0] (n=6)|
|Startup maximum observed long-animation-frame (ms)|252.6|178.8|256.1|273.3|196.2|226.1|-13.4 [-190.7, 276.6] (n=6)|+6.7%|16.2 [-108.9, 306.6] (n=6)|+8.2%|8.0 [-232.6, 120.5] (n=6)|
|Startup LoAF attributed forced style/layout sum (ms)|74.5|108.8|45.5|53.8|66.7|103.0|40.1 [-50.4, 74.6] (n=6)|+18.1%|-23.9 [-187.8, 33.0] (n=6)|-27.8%|-51.1 [-174.8, -11.4] (n=6)|

Startup endpoint observed ranges, not p95/p99 at n<20:
- dashboard-ready: main 554.4–1547.7; p1 528.4–1406.2; p2 666.9–1393.5; p3 687.5–1469.2; p3a 499.0–1220.4; p3b 538.4–1197.0
- alpaca-ready: main 810.5–2358.2; p1 1080.1–1967.5; p2 946.3–2368.9; p3 1045.7–2006.0; p3a 728.4–1976.1; p3b 834.7–1934.1
- finn-ready: main 785.0–2251.4; p1 1078.3–1947.7; p2 922.8–2378.0; p3 1044.4–1867.7; p3a 711.8–1822.0; p3b 811.8–1916.1
- claude-ready: main 811.2–2358.7; p1 1080.2–1965.9; p2 946.7–2388.3; p3 1046.6–2006.5; p3a 729.8–1976.4; p3b 835.2–1934.3

### Quiet selection timing (ms, median)


**Cold 750 rows; fast quote**

|Metric|main|p1|p2|p3|p3a|p3b|P3−P2 paired median, 95% descriptive block bootstrap|P3 vs P2 p50 change|P3−main paired|P3 vs main p50 change|P3a−P3b identical-byte paired|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|returnMs|153.0|152.3|78.9|94.5|123.1|106.9|-3.8 [-126.7, 135.0] (n=6)|+19.8%|-11.1 [-73.9, 57.7] (n=6)|-38.2%|-7.1 [-238.6, 57.5] (n=6)|
|firstChart|571.2|754.7|485.6|443.9|478.0|634.0|-51.4 [-319.0, 262.4] (n=6)|-8.6%|-27.7 [-616.5, 96.4] (n=6)|-22.3%|-62.6 [-265.5, 69.3] (n=6)|
|firstQuote|356.1|529.8|292.8|268.4|388.2|398.9|-29.2 [-201.1, 301.5] (n=6)|-8.3%|-33.7 [-420.2, 146.4] (n=6)|-24.6%|-4.6 [-221.9, 92.9] (n=6)|
|firstBoth|571.2|754.7|485.6|443.9|478.0|634.0|-51.4 [-319.0, 262.4] (n=6)|-8.6%|-27.7 [-616.5, 96.4] (n=6)|-22.3%|-62.6 [-265.5, 69.3] (n=6)|
|firstLiveWorker|949.1|1125.1|996.4|837.4|709.0|1124.8|-141.0 [-533.7, 48.1] (n=6)|-16.0%|-34.0 [-1053.5, 245.7] (n=6)|-11.8%|-355.0 [-523.3, 73.9] (n=6)|
|firstDraw|622.6|803.6|520.1|511.3|517.9|686.9|-39.2 [-297.0, 276.8] (n=6)|-1.7%|-16.3 [-672.9, 95.5] (n=6)|-17.9%|-96.7 [-279.5, 50.2] (n=6)|
|firstLiveDraw|968.9|1185.3|1042.6|873.7|735.8|1203.2|-164.7 [-775.9, 52.7] (n=6)|-16.2%|-26.4 [-1167.5, 277.1] (n=6)|-9.8%|-380.9 [-588.7, 99.5] (n=6)|
|frameMs|962.6|1171.7|1025.1|860.9|726.5|1188.7|-155.9 [-737.3, 51.7] (n=6)|-16.0%|-30.8 [-1112.9, 274.3] (n=6)|-10.6%|-378.7 [-579.9, 78.7] (n=6)|
|Market fetch start|153.6|157.6|79.4|97.2|123.6|110.8|-2.5 [-120.2, 136.0] (n=6)|+22.3%|-10.3 [-73.0, 62.5] (n=6)|-36.7%|-7.3 [-241.0, 54.3] (n=6)|
|Market planned wait + timer delivery|186.5|216.0|186.8|184.6|195.9|205.7|-2.5 [-13.9, 16.7] (n=6)|-1.2%|1.4 [-30.1, 17.1] (n=6)|-1.0%|-11.1 [-39.6, 36.1] (n=6)|
|Market dispatch → response|86.1|137.5|72.9|64.4|92.9|119.4|-1.7 [-87.2, 143.8] (n=6)|-11.8%|14.7 [-250.8, 44.4] (n=6)|-25.2%|-16.0 [-108.8, 19.7] (n=6)|
|Market response → JSON completed|10.0|9.7|7.6|9.4|19.1|13.0|1.2 [-2.9, 5.2] (n=6)|+24.5%|1.5 [-87.7, 3.1] (n=6)|-6.0%|5.3 [-0.2, 44.5] (n=6)|
|Market JSON completed → first history chart sync|114.7|121.2|116.8|55.4|45.6|56.6|-43.1 [-147.9, 10.9] (n=6)|-52.6%|-68.5 [-213.7, 41.6] (n=6)|-51.7%|-4.4 [-41.0, 50.9] (n=6)|
|Selected quote fetch start|153.6|157.6|79.4|97.2|123.6|110.8|-2.5 [-119.8, 136.2] (n=6)|+22.3%|-10.1 [-73.0, 62.9] (n=6)|-36.7%|-7.3 [-241.0, 54.7] (n=6)|
|Quote planned wait + timer delivery|122.2|165.0|123.6|121.2|133.9|139.8|-2.3 [-24.9, 0.8] (n=6)|-1.9%|-0.3 [-20.2, 0.8] (n=6)|-0.8%|-4.8 [-64.1, 12.4] (n=6)|
|Quote dispatch → response|77.4|125.9|48.2|33.5|105.2|67.0|-13.4 [-42.0, 116.5] (n=6)|-30.5%|-11.8 [-297.0, 90.2] (n=6)|-56.7%|38.2 [1.0, 45.5] (n=6)|
|Quote response → JSON completed|10.8|23.0|5.4|4.1|9.8|2.1|-0.9 [-4.0, 28.6] (n=6)|-25.7%|3.5 [-26.9, 35.7] (n=6)|-62.5%|4.3 [-12.0, 14.7] (n=6)|
|First worker post→response|281.1|364.2|484.5|317.4|227.1|474.4|-185.0 [-450.9, 111.8] (n=6)|-34.5%|-4.8 [-417.4, 156.5] (n=6)|+12.9%|-256.1 [-424.5, 146.4] (n=6)|
|History-check summed elapsed|98.4|104.7|85.1|34.3|28.3|41.5|-39.2 [-118.8, 4.2] (n=6)|-59.7%|-62.8 [-204.8, 21.5] (n=6)|-65.1%|-19.2 [-26.7, 9.0] (n=6)|
|Chart sync summed elapsed|171.1|229.6|137.6|136.0|148.3|173.2|-9.7 [-154.1, 34.7] (n=6)|-1.1%|-33.8 [-124.2, 63.2] (n=6)|-20.5%|-36.9 [-234.6, 45.8] (n=6)|
|Chart draw summed elapsed|66.5|72.0|70.4|69.1|48.9|63.8|-5.4 [-55.7, 10.4] (n=6)|-1.9%|-4.6 [-139.8, 22.8] (n=6)|+3.8%|-1.7 [-22.1, 9.6] (n=6)|
|History checks (count)|1.0|1.0|1.0|1.0|1.0|1.0|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|
|Chart sync callbacks (count)|11.0|11.0|11.0|11.0|11.0|11.0|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|
|Chart draw callbacks (count)|6.0|5.5|5.5|5.0|5.0|5.0|-1.0 [-1.0, 0.0] (n=6)|-9.1%|-1.0 [-1.5, -1.0] (n=6)|-16.7%|0.0 [-0.5, 0.5] (n=6)|
- firstBoth observed min–max: main 331.2–1316.9; p1 371.4–1434.0; p2 351.9–998.1; p3 294.0–883.2; p3a 415.8–903.1; p3b 352.7–923.5
- frameMs observed min–max: main 560.1–2443.0; p1 549.9–2842.5; p2 632.6–1788.7; p3 487.2–1289.3; p3a 629.0–1746.3; p3b 906.8–1503.5

**Uncached 210 rows; slow quote**

|Metric|main|p1|p2|p3|p3a|p3b|P3−P2 paired median, 95% descriptive block bootstrap|P3 vs P2 p50 change|P3−main paired|P3 vs main p50 change|P3a−P3b identical-byte paired|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|returnMs|76.9|57.5|49.3|39.4|33.8|33.2|-9.2 [-37.4, 8.3] (n=6)|-20.2%|-22.5 [-59.8, 48.3] (n=6)|-48.8%|-2.6 [-30.5, 38.1] (n=6)|
|firstChart|302.9|435.9|388.3|384.2|378.2|626.5|-56.6 [-601.8, 169.4] (n=6)|-1.1%|50.6 [-254.8, 90.2] (n=6)|+26.8%|-164.8 [-537.4, 251.7] (n=6)|
|firstQuote|563.3|599.8|598.2|550.7|486.2|853.9|6.6 [-699.7, 283.7] (n=6)|-7.9%|14.7 [-262.8, 167.9] (n=6)|-2.2%|-449.3 [-581.8, 215.9] (n=6)|
|firstBoth|563.3|599.8|598.2|550.7|486.2|853.9|6.6 [-699.7, 283.7] (n=6)|-7.9%|14.7 [-262.8, 167.9] (n=6)|-2.2%|-449.3 [-581.8, 215.9] (n=6)|
|firstLiveWorker|691.4|635.8|624.4|577.1|525.5|938.2|-3.8 [-723.8, 325.4] (n=6)|-7.6%|-76.2 [-669.3, 144.8] (n=6)|-16.5%|-463.5 [-624.6, 261.2] (n=6)|
|firstDraw|579.1|623.5|609.1|561.8|511.4|889.0|4.8 [-789.9, 361.1] (n=6)|-7.8%|29.8 [-251.8, 213.6] (n=6)|-3.0%|-450.8 [-650.4, 238.7] (n=6)|
|firstLiveDraw|709.2|653.4|651.1|940.0 (n=1)|902.7 (n=2)|1086.5 (n=3)|221.2 [221.2, 221.2] (n=1)|+44.4%|314.6 [314.6, 314.6] (n=1)|+32.6%|—|
|frameMs|701.5|649.1|632.6|603.8|550.3|1022.2|6.7 [-737.9, 359.3] (n=6)|-4.5%|-57.9 [-652.7, 179.1] (n=6)|-13.9%|-488.0 [-698.2, 264.3] (n=6)|
|Market fetch start|77.4|61.0|53.6|41.7|34.3|33.8|-6.7 [-36.7, 5.8] (n=6)|-22.2%|-19.1 [-61.8, 49.0] (n=6)|-46.1%|-3.8 [-30.5, 43.8] (n=6)|
|Market planned wait + timer delivery|180.4|196.8|187.1|184.8|181.6|222.0|-3.2 [-57.1, 6.5] (n=6)|-1.2%|4.6 [-2.8, 8.0] (n=6)|+2.5%|-25.8 [-67.9, 26.3] (n=6)|
|Market dispatch → response|27.0|83.7|98.8|40.1|111.2|276.3|-64.5 [-411.0, 137.6] (n=6)|-59.4%|18.8 [-124.1, 75.6] (n=6)|+48.2%|-107.4 [-401.4, 163.1] (n=6)|
|Market response → JSON completed|2.9|37.1|11.3|17.8|9.0|19.7|-0.2 [-44.6, 31.1] (n=6)|+58.0%|10.0 [-69.2, 31.7] (n=6)|+505.1%|-12.2 [-76.0, 83.3] (n=6)|
|Market JSON completed → first history chart sync|15.8|11.9|12.5|7.6|15.2|27.1|-5.0 [-52.3, 11.6] (n=6)|-39.4%|-7.5 [-30.6, 3.4] (n=6)|-51.7%|-5.9 [-53.4, 17.2] (n=6)|
|Selected quote fetch start|77.4|61.0|53.6|41.8|34.3|33.8|-6.7 [-36.8, 5.9] (n=6)|-22.1%|-19.1 [-61.8, 49.1] (n=6)|-46.1%|-3.8 [-30.5, 43.8] (n=6)|
|Quote planned wait + timer delivery|364.6|432.0|366.5|371.0|361.9|415.8|5.1 [-19.7, 138.6] (n=6)|+1.2%|2.8 [-27.1, 140.0] (n=6)|+1.8%|-48.9 [-259.6, -2.4] (n=6)|
|Quote dispatch → response|100.7|99.9|98.0|71.2|34.8|244.5|-26.8 [-573.0, 182.8] (n=6)|-27.4%|13.5 [-252.6, 52.3] (n=6)|-29.3%|-210.2 [-417.8, 112.3] (n=6)|
|Quote response → JSON completed|7.4|9.6|24.8|3.2|7.2|33.1|-21.5 [-86.5, 5.0] (n=6)|-87.1%|-1.1 [-8.7, 3.9] (n=6)|-56.8%|-0.8 [-102.8, 124.4] (n=6)|
|First worker post→response|362.4|65.4|50.4|59.0|50.5|101.8|4.3 [-116.2, 199.0] (n=6)|+17.1%|-282.2 [-578.7, -62.3] (n=6)|-83.7%|-59.7 [-192.9, 60.7] (n=6)|
|History-check summed elapsed|5.0|2.0|3.1|2.9|2.7|4.5|-1.3 [-16.7, 3.8] (n=6)|-4.8%|-1.4 [-16.3, 0.6] (n=6)|-40.4%|-0.6 [-4.2, 1.5] (n=6)|
|Chart sync summed elapsed|87.6|90.3|85.3|106.6|58.0|104.8|-16.4 [-33.3, 48.8] (n=6)|+25.0%|28.6 [-42.1, 74.5] (n=6)|+21.7%|-17.8 [-112.4, 39.0] (n=6)|
|Chart draw summed elapsed|40.9|38.4|69.1|47.4|37.5|67.3|-21.0 [-80.4, 67.2] (n=6)|-31.4%|11.6 [-29.3, 79.2] (n=6)|+15.8%|-43.8 [-103.3, 12.8] (n=6)|
|History checks (count)|1.0|1.0|1.0|1.0|1.0|1.0|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|
|Chart sync callbacks (count)|11.0|11.0|11.0|11.0|11.0|11.0|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|
|Chart draw callbacks (count)|6.0|7.0|6.5|5.0|5.0|5.0|-2.0 [-2.0, -0.5] (n=6)|-23.1%|-1.0 [-2.0, -1.0] (n=6)|-16.7%|0.0 [-0.5, 0.5] (n=6)|
- firstBoth observed min–max: main 451.1–899.1; p1 524.2–1006.4; p2 414.8–1208.0; p3 420.8–830.1; p3a 396.0–927.4; p3b 557.1–1082.9
- frameMs observed min–max: main 469.4–1565.1; p1 585.0–1074.1; p2 430.3–1288.0; p3 469.7–938.2; p3a 423.1–1101.6; p3b 604.6–1200.7

**Return to cached 750 rows**

|Metric|main|p1|p2|p3|p3a|p3b|P3−P2 paired median, 95% descriptive block bootstrap|P3 vs P2 p50 change|P3−main paired|P3 vs main p50 change|P3a−P3b identical-byte paired|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|returnMs|64.6|39.6|32.2|26.9|26.4|39.0|-4.7 [-142.9, 15.9] (n=6)|-16.6%|-35.6 [-125.6, -13.3] (n=6)|-58.5%|-4.7 [-29.6, 23.0] (n=6)|
|firstChart|326.4|48.5|39.8|29.9|31.8|50.3|-10.3 [-170.2, 16.9] (n=6)|-24.9%|-290.6 [-451.7, -241.2] (n=6)|-90.8%|-4.4 [-32.6, 8.4] (n=6)|
|firstQuote|46.7|20.9|19.4|13.9|17.9|20.6|-6.9 [-52.8, 7.2] (n=6)|-28.4%|-34.9 [-99.5, -12.7] (n=6)|-70.2%|-7.0 [-22.6, 16.5] (n=6)|
|firstBoth|326.4|48.5|39.8|29.9|31.8|50.3|-10.3 [-170.2, 16.9] (n=6)|-24.9%|-290.6 [-451.7, -241.2] (n=6)|-90.8%|-4.4 [-32.6, 8.4] (n=6)|
|firstLiveWorker|642.5|92.8|104.3|84.5|78.3|111.7|-23.3 [-285.2, 12.8] (n=6)|-19.1%|-561.5 [-975.0, -387.0] (n=6)|-86.9%|-21.7 [-82.8, 97.2] (n=6)|
|firstDraw|362.9|78.3|84.7|74.2|69.5|97.6|-13.3 [-314.5, 28.1] (n=6)|-12.5%|-288.7 [-477.9, -227.8] (n=6)|-79.6%|-13.2 [-33.7, 50.1] (n=6)|
|firstLiveDraw|658.2|124.9|138.5|109.9|100.8|168.2|-28.1 [-322.7, 18.9] (n=6)|-20.6%|-551.3 [-964.7, -389.3] (n=6)|-83.3%|-59.9 [-122.5, 112.6] (n=6)|
|frameMs|648.8|113.3|130.9|100.3|90.8|156.8|-31.1 [-326.9, 19.5] (n=6)|-23.4%|-553.1 [-966.2, -389.4] (n=6)|-84.5%|-58.4 [-121.6, 101.5] (n=6)|
|Market fetch start|65.1|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Market planned wait + timer delivery|180.4|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Market dispatch → response|40.5|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Market response → JSON completed|6.3|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Market JSON completed → first history chart sync|31.8|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Selected quote fetch start|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Quote planned wait + timer delivery|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Quote dispatch → response|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|Quote response → JSON completed|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|— (n=0)|—|—|—|—|—|
|First worker post→response|263.0|48.3|65.8|47.4|45.5|55.2|-23.4 [-110.0, 4.4] (n=6)|-27.8%|-217.3 [-524.7, -136.0] (n=6)|-82.0%|-13.2 [-53.6, 88.2] (n=6)|
|History-check summed elapsed|18.3|0.0|0.0|0.1|0.1|0.0|0.0 [-0.1, 0.1] (n=6)|—|-18.2 [-27.1, -11.9] (n=6)|-99.5%|0.1 [-0.1, 0.1] (n=6)|
|Chart sync summed elapsed|43.3|42.8|33.1|35.5|30.4|48.6|4.5 [-150.2, 19.2] (n=6)|+7.2%|-14.6 [-49.7, 10.2] (n=6)|-17.9%|-18.1 [-38.7, -3.9] (n=6)|
|Chart draw summed elapsed|22.3|26.7|17.6|19.7|23.4|22.2|0.8 [-12.9, 16.6] (n=6)|+11.9%|-4.9 [-27.6, 5.9] (n=6)|-11.7%|0.3 [-19.8, 67.6] (n=6)|
|History checks (count)|1.0|1.0|1.0|1.0|1.0|1.0|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|
|Chart sync callbacks (count)|9.0|9.0|9.0|9.0|9.0|9.0|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|+0.0%|0.0 [0.0, 0.0] (n=6)|
|Chart draw callbacks (count)|4.0|3.0|3.0|3.0|3.0|3.0|0.0 [0.0, 1.0] (n=6)|+0.0%|-1.0 [-1.0, -1.0] (n=6)|-25.0%|0.0 [0.0, 0.5] (n=6)|
- firstBoth observed min–max: main 279.2–553.9; p1 30.5–55.4; p2 32.4–268.5; p3 24.1–59.7; p3a 23.5–91.3; p3b 31.5–86.5
- frameMs observed min–max: main 488.1–1182.6; p1 89.8–127.2; p2 83.4–587.0; p3 71.7–120.9; p3a 66.1–352.1; p3b 96.5–252.8

### Whole-block interference sensitivity (not the primary estimate)
A preliminary summary computation unintentionally overlapped block 4, around 14:08:10–14:08:27 UTC. Primary tables retain all blocks. This predefined incident-based whole-block omission is a separate sensitivity only, not a selection of favorable rows.
|Endpoint|P3−P2 all-block paired median|P3−P2 excluding block 4|P3a−P3b all|P3a−P3b excluding block 4|
|---|---:|---:|---:|---:|
|Dashboard ready|217.0|75.7|-41.3|-363.5|
|Alpaca ready|145.8|-86.9|77.2|-243.9|
|Selection 1 verified-ready frame|-155.9|-121.4|-378.7|-432.7|
|Selection 2 verified-ready frame|6.7|43.8|-488.0|-556.5|
|Selection 3 verified-ready frame|-31.1|-19.7|-58.4|-86.4|

Notes: p95/p99 omitted below 20/100 observations. Six fresh page blocks do not establish a latency SLA. Stage medians are not additive and chart/worker network paths overlap. Raw timer delivery, route/body completion, worker message and callback timing include host scheduling; no attribution to external provider or GC without direct evidence. A/A differences are direct same-runtime variability evidence, not a formal upper bound on noise. A confidence interval crossing zero does not establish equivalence.

### Separate CPU sampling diagnostics (not elapsed gates)

p3a (block 0)
startupCPU top sampled self elapsed (ms): [('(program)', 1186.6), ('(idle)', 515.9), ('(garbage collector)', 176.2), ('scrollTo', 71.0), ('(anonymous) / exchange-calendar.js:1', 65.9), ('fit', 40.1), ('fetch', 25.2), ('dateMs / exchange-calendar.js:16', 20.4), ('(anonymous) / journal.js:1', 18.6), ('(anonymous)', 13.9), ('window.fetch', 10.2), ('update', 8.9)]
startupCPU selected inclusive sampled elapsed (overlap allowed): [('loadFromCloud / journal.js:98', 95.5), ('renderWorkspace / market-intelligence.js:368', 63.2), ('renderOptions / market-intelligence.js:674', 46.3), ('dpPaintOptions / market-intelligence.js:716', 22.7), ('dpAnalysisInput / market-intelligence.js:515', 20.2), ('dpSLSyncCalendar / market-intelligence.js:786', 2.4), ('dpVaultRender / market-intelligence.js:884', 1.1), ('dpSyncVaultAccount / market-intelligence.js:1038', 1.1), ('dpCompletedHistory / market-intelligence.js:503', 0.6)]
startupCPU fit sampled caller chains: [('fit ← (root)', 40.1)]
startupCPU scrollTo sampled caller chains: [('scrollTo ← page / market-intelligence.js:8 ← window.dpRestoreWorkspace / market-intelligence.js:20 ← applyPrefs / account-and-watchlist.js:46 ← loadFromCloud / journal.js:98 ← (anonymous) / firebase-app-compat.js:4 ← (root)', 71.0)]
startupCPU (garbage collector) sampled caller chains: [('(garbage collector) ← (root)', 176.2)]
coldCPU top sampled self elapsed (ms): [('(idle)', 3143.5), ('(program)', 511.6), ('getClientRects', 336.8), ('(anonymous)', 125.9), ('fetch', 36.1), ('innerSerialize', 25.9), ('arLevelTips / market-intelligence.js:1349', 17.7), ('getPropertyValue', 15.7), ('parts / exchange-calendar.js:14', 14.4), ('key / exchange-calendar.js:15', 12.5), ('draw / price-chart.js:272', 11.4), ('dateMs / exchange-calendar.js:16', 10.5)]
coldCPU selected inclusive sampled elapsed (overlap allowed): [('renderWorkspace / market-intelligence.js:368', 224.0), ('retrieveMarket / market-intelligence.js:157', 214.6), ('dpPaintOptions / market-intelligence.js:716', 165.0), ('draw / price-chart.js:272', 128.5), ('renderOptions / market-intelligence.js:674', 78.4), ('historyProblem / v9-engine-refactor.js:113', 23.7), ('DPV9.historyProblem', 23.7), ('dpAnalysisInput / market-intelligence.js:515', 8.7), ('dpCompletedHistory / market-intelligence.js:503', 4.4)]
coldCPU fit sampled caller chains: [('fit ← (root)', 3.1)]
coldCPU getClientRects sampled caller chains: [('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← renderWorkspace / market-intelligence.js:368 ← retrieveMarket / market-intelligence.js:157 ← $.onclick / market-intelligence.js:261 ← click', 93.4), ('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← dpPaintOptions / market-intelligence.js:716 ← worker.onmessage / market-intelligence.js:640 ← (root)', 70.5), ('getClientRects ← visible / price-chart.js:205 ← draw / price-chart.js:272 ← (anonymous) / price-chart.js:271 ← (root)', 47.2), ('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← dpPaintOptions / market-intelligence.js:716 ← dpPaintSynchronous / market-intelligence.js:665 ← renderOptions / market-intelligence.js:674 ← renderWorkspace / market-intelligence.js:368', 45.2), ('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← (anonymous) / market-intelligence.js:456 ← dispatchEvent ← dpPublishQuotes / journal.js:1834 ← quoteForSelection / market-intelligence.js:204', 33.6)]
coldCPU (garbage collector) sampled caller chains: [('(garbage collector) ← (root)', 6.1)]

p3 (block 0)
startupCPU top sampled self elapsed (ms): [('(program)', 898.7), ('(idle)', 448.9), ('dpWatchCacheWrite / journal.js:1823', 114.8), ('scrollTo', 41.8), ('(anonymous) / exchange-calendar.js:1', 23.5), ('$.onclick / market-intelligence.js:464', 19.6), ('fit', 18.6), ('paint', 13.9), ('(anonymous) / journal.js:1', 12.4), ('$ / market-intelligence.js:2', 12.1), ('(garbage collector)', 11.2), ('window.fetch', 9.5)]
startupCPU selected inclusive sampled elapsed (overlap allowed): [('loadFromCloud / journal.js:98', 54.4), ('renderWorkspace / market-intelligence.js:368', 45.8), ('renderOptions / market-intelligence.js:674', 35.3), ('dpPaintOptions / market-intelligence.js:716', 23.0), ('dpAnalysisInput / market-intelligence.js:515', 6.2), ('dpVaultRender / market-intelligence.js:884', 1.3), ('dpSLSyncCalendar / market-intelligence.js:786', 1.1), ('clearOverview / market-intelligence.js:378', 1.1)]
startupCPU fit sampled caller chains: [('fit ← (root)', 18.6)]
startupCPU scrollTo sampled caller chains: [('scrollTo ← page / market-intelligence.js:8 ← window.dpRestoreWorkspace / market-intelligence.js:20 ← applyPrefs / account-and-watchlist.js:46 ← loadFromCloud / journal.js:98 ← (anonymous) / firebase-app-compat.js:4 ← (root)', 41.8)]
startupCPU dpWatchCacheWrite sampled caller chains: [('dpWatchCacheWrite / journal.js:1823 ← dpWatchCacheSave / journal.js:1824 ← (anonymous) / market-intelligence.js:474 ← (root)', 114.8)]
startupCPU (garbage collector) sampled caller chains: [('(garbage collector) ← (root)', 11.2)]
coldCPU top sampled self elapsed (ms): [('(idle)', 3266.7), ('(program)', 886.5), ('getClientRects', 391.8), ('widthOf / price-chart.js:290', 39.7), ('(anonymous)', 22.5), ('parts / exchange-calendar.js:14', 21.4), ('fetch', 18.7), ('getElementById', 16.5), ('dpSLSyncCalendar / market-intelligence.js:786', 14.7), ('draw / price-chart.js:272', 13.1), ('quality / v9-engine-refactor.js:8', 10.9), ('historyProblem / v9-engine-refactor.js:113', 10.0)]
coldCPU selected inclusive sampled elapsed (overlap allowed): [('renderWorkspace / market-intelligence.js:368', 268.8), ('retrieveMarket / market-intelligence.js:157', 252.1), ('draw / price-chart.js:272', 164.7), ('dpPaintOptions / market-intelligence.js:716', 164.5), ('renderOptions / market-intelligence.js:674', 123.1), ('historyProblem / v9-engine-refactor.js:113', 40.8), ('DPV9.historyProblem', 40.8), ('dpAnalysisInput / market-intelligence.js:515', 19.4), ('dpSLSyncCalendar / market-intelligence.js:786', 14.7), ('dpCompletedHistory / market-intelligence.js:503', 3.5)]
coldCPU fit sampled caller chains: [('fit ← (root)', 6.4)]
coldCPU getClientRects sampled caller chains: [('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← renderWorkspace / market-intelligence.js:368 ← retrieveMarket / market-intelligence.js:157 ← $.onclick / market-intelligence.js:261 ← click', 86.2), ('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← (anonymous) / market-intelligence.js:456 ← dispatchEvent ← dpPublishQuotes / journal.js:1834 ← quoteForSelection / market-intelligence.js:204', 69.8), ('getClientRects ← visible / price-chart.js:205 ← draw / price-chart.js:272 ← (anonymous) / price-chart.js:271 ← (root)', 67.7), ('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← dpPaintOptions / market-intelligence.js:716 ← worker.onmessage / market-intelligence.js:640 ← (root)', 59.6), ('getClientRects ← visible / price-chart.js:205 ← load / price-chart.js:230 ← sync / price-chart.js:231 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:697 ← dpPaintOptions / market-intelligence.js:716 ← dpPaintSynchronous / market-intelligence.js:665 ← renderOptions / market-intelligence.js:674 ← renderWorkspace / market-intelligence.js:368', 54.9)]
coldCPU (garbage collector) sampled caller chains: [('(garbage collector) ← (root)', 9.0)]

p2 (block 0)
startupCPU top sampled self elapsed (ms): [('(program)', 858.6), ('(idle)', 577.3), ('fit', 179.3), ('requestAnimationFrame', 126.4), ('scrollTo', 94.5), ('(anonymous) / exchange-calendar.js:1', 87.0), ('(garbage collector)', 74.3), ('(anonymous)', 21.5), ('update', 16.5), ('window.observeReady', 11.1), ('evaluate', 10.8), ('(anonymous) / journal.js:1', 9.0)]
startupCPU selected inclusive sampled elapsed (overlap allowed): [('loadFromCloud / journal.js:98', 113.9), ('renderWorkspace / market-intelligence.js:368', 18.0), ('renderOptions / market-intelligence.js:650', 12.4), ('dpPaintOptions / market-intelligence.js:692', 6.7), ('dpAnalysisInput / market-intelligence.js:491', 2.3), ('clearOverview / market-intelligence.js:378', 1.9), ('dpSLSyncCalendar / market-intelligence.js:762', 1.1), ('dpVaultRender / market-intelligence.js:860', 1.1), ('dpSyncVaultAccount / market-intelligence.js:1014', 1.1)]
startupCPU fit sampled caller chains: [('fit ← (root)', 179.3)]
startupCPU scrollTo sampled caller chains: [('scrollTo ← page / market-intelligence.js:8 ← window.dpRestoreWorkspace / market-intelligence.js:20 ← applyPrefs / account-and-watchlist.js:46 ← loadFromCloud / journal.js:98 ← (anonymous) / firebase-app-compat.js:4 ← (root)', 94.5)]
startupCPU (garbage collector) sampled caller chains: [('(garbage collector) ← (root)', 74.3)]
coldCPU top sampled self elapsed (ms): [('(idle)', 3190.8), ('(program)', 850.8), ('getClientRects', 294.3), ('(anonymous)', 98.3), ('parts / exchange-calendar.js:14', 36.3), ('getPropertyValue', 28.4), ('fetch', 24.1), ('set / price-chart.js:164', 21.2), ('closest', 10.9), ('updateDistances / price-chart.js:200', 10.4), ('(garbage collector)', 9.6), ('draw / price-chart.js:229', 8.8)]
coldCPU selected inclusive sampled elapsed (overlap allowed): [('renderWorkspace / market-intelligence.js:368', 230.4), ('retrieveMarket / market-intelligence.js:157', 208.7), ('draw / price-chart.js:229', 149.4), ('dpPaintOptions / market-intelligence.js:692', 136.8), ('renderOptions / market-intelligence.js:650', 84.0), ('historyProblem / v9-engine-refactor.js:113', 46.9), ('DPV9.historyProblem', 46.9), ('dpAnalysisInput / market-intelligence.js:491', 9.1), ('dpCompletedHistory / market-intelligence.js:479', 2.5)]
coldCPU fit sampled caller chains: [('fit ← (root)', 1.6)]
coldCPU getClientRects sampled caller chains: [('getClientRects ← visible / price-chart.js:166 ← load / price-chart.js:191 ← sync / price-chart.js:192 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:673 ← renderWorkspace / market-intelligence.js:368 ← retrieveMarket / market-intelligence.js:157 ← $.onclick / market-intelligence.js:261 ← click', 112.0), ('getClientRects ← visible / price-chart.js:166 ← draw / price-chart.js:229 ← (anonymous) / price-chart.js:228 ← (root)', 72.5), ('getClientRects ← visible / price-chart.js:166 ← load / price-chart.js:191 ← sync / price-chart.js:192 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:673 ← dpPaintOptions / market-intelligence.js:692 ← worker.onmessage / market-intelligence.js:616 ← (root)', 39.8), ('getClientRects ← visible / price-chart.js:166 ← load / price-chart.js:191 ← sync / price-chart.js:192 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:673 ← dpPaintOptions / market-intelligence.js:692 ← dpPaintSynchronous / market-intelligence.js:641 ← renderOptions / market-intelligence.js:650 ← renderWorkspace / market-intelligence.js:368', 30.9), ('getClientRects ← visible / price-chart.js:166 ← load / price-chart.js:191 ← sync / price-chart.js:192 ← DPPriceChart.sync ← dpSyncPriceChart / market-intelligence.js:673 ← (anonymous) / market-intelligence.js:432 ← dispatchEvent ← dpPublishQuotes / journal.js:1834 ← quoteForSelection / market-intelligence.js:204', 16.2)]
coldCPU (garbage collector) sampled caller chains: [('(garbage collector) ← (root)', 9.6)]
