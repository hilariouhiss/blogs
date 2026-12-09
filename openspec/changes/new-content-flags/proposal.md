# 提案：脚手架支持参数与可选属性

## Why

`pnpm new` 现在只能问答，创建后还要自己打开文件；tags、status、source 等属性得手填。熟练后想一条命令建好，或让脚本调用。

## What Changes

- 支持参数模式：`pnpm new "标题" --type concept --domain RTOS --tags "RTOS,FreeRTOS" --open`；不带参数仍走向导。
- 可选写入 tags/status/source/platform/source_type；文章支持 tags。
- 创建后按 $VISUAL/$EDITOR（否则 code）打开；向导默认打开，参数模式要显式 `--open`。
- `--article`、`--inbox`、`--no-open`、`--help`。

## Capabilities

### New Capabilities

无：本地工具，站点行为不变（`skip_specs: true`）。

### Modified Capabilities

无。

## Impact

- `scripts/new-content.mjs`、`tests/new-content.test.ts`、`README.md`。
