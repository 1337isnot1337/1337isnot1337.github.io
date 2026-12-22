# Recorded Hack CPU pipeline trace

Source: `1337isnot1337/nand2tetris-verilog-improved`, commit
`063f0c4a24cefde327ffba93678ff5586608791d`.

Why isn’t there a line for 195 ns? I’m printing on the falling edge, i.e. at
20, 30, 40 ns, etc. The clock period is 10 ns and reset comes off at 12 ns. By
the time I print D the write on the previous rising edge has gone through.

Take the last five rows of `trace.csv` (170 to 210 ns). At 190 ns I have
`D;JGT` at 6, D=0 and A=5. The predictor guessed 5. It should have been 7. At
195 ns I throw out the subtraction at 5. Look down the `execute_inst` column at
200 and 210 ns. Why is 8a80 there twice? They’re both NOPs. I put the first one
there to fill the hole. The 0 in `execute_pc` is from clearing that register.
We didn’t go back to the start of the program. The second NOP is instruction 7.
D is still 0.

## Sources

- https://github.com/1337isnot1337/nand2tetris-verilog-improved/blob/063f0c4a24cefde327ffba93678ff5586608791d/05/mod_cpu_tests.sv#L42-L65
- https://github.com/1337isnot1337/nand2tetris-verilog-improved/blob/063f0c4a24cefde327ffba93678ff5586608791d/05/cpu_optimized.sv#L131-L207
- https://github.com/1337isnot1337/nand2tetris-verilog-improved/blob/063f0c4a24cefde327ffba93678ff5586608791d/05/globalHistoryBranchPredictor.sv
- https://github.com/1337isnot1337/nand2tetris-verilog-improved/blob/063f0c4a24cefde327ffba93678ff5586608791d/02/alu_optimized.sv

## Reproduce

Start in an empty directory with `monitor.sv` and `harness.sv`. This downloads
the four source files at the revision above.

```sh
mkdir -p 02 05
base=https://raw.githubusercontent.com/1337isnot1337/nand2tetris-verilog-improved/063f0c4a24cefde327ffba93678ff5586608791d
for f in 02/alu_optimized.sv 05/cpu_optimized.sv 05/globalHistoryBranchPredictor.sv 05/mod_cpu_tests.sv; do
  curl -fL "$base/$f" -o "$f"
done
cd 05
iverilog -g2012 -s mod_cpu_tests -s trace_monitor -o ../monitored mod_cpu_tests.sv cpu_optimized.sv ../monitor.sv
vvp ../monitored | grep '^TRACE' | sed 's/^TRACE //' | head -21 > ../trace.csv
verilator --binary --timing -Wno-fatal --top-module trace_harness --Mdir ../obj mod_cpu_tests.sv cpu_optimized.sv ../monitor.sv ../harness.sv
../obj/Vtrace_harness | grep '^TRACE' | sed 's/^TRACE //' | head -21 > ../verilator-trace.csv
diff -u ../trace.csv ../verilator-trace.csv
```

I got the same 20 rows in Icarus Verilog 13.0 and Verilator 5.054 with the
original RTL and testbench. Icarus warns about the sensitivity list for
`rdata`. It’s assigned a constant. Through 210 ns the program hasn’t read
external memory yet, so I’ve only included the first 210 ns here. These times
are on the testbench clock.
