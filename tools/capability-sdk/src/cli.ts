#!/usr/bin/env node
/**
 * Capability SDK 进程入口（ECO-20）。
 *
 * 只做 argv → runCli 转发；全部可测逻辑在 sdk.ts / scaffold.ts。
 * 独立入口文件的进程侧分支（exitCode）不计入单测覆盖率。
 */
import { runCli } from './sdk.js';

process.exitCode = runCli(process.argv.slice(2), {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
  cwd: () => process.cwd(),
});
