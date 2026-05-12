# autopost

基于 `NestJS + TypeScript` 的内容发布服务，用于接收文件和文本内容，写入本地克隆的 GitHub Pages 仓库，并自动 `git add / commit / push`，由目标仓库现有的 GitHub Actions 完成部署。

## 功能概览

- HTTP 上传文件：`multipart/form-data`
- WebSocket 上传文件：`Socket.IO + base64`
- 监听日期目录并自动发布内容
- 自动写入每日 Markdown 文章
- 自动生成 `frontmatter`
- 自动保存图片、音频、视频和其他附件
- 自动推送到目标 Git 仓库

## 技术栈

- Node.js `v23`
- NestJS 11
- TypeScript
- Socket.IO
- Joi 配置校验
- Luxon 时区处理

说明：项目当前按 `Node.js v23` 开发和验证，但 `v23` 不是长期维护版。生产环境建议切换到偶数 LTS 版本，例如 Node 22 或 24。

## 快速开始

```bash
npm install
```

复制环境变量模板并修改为你的实际路径：

```bash
copy .env.example .env
```

启动开发模式：

```bash
npm run start:dev
```

默认地址：

- HTTP: `http://127.0.0.1:3000/api`
- WebSocket namespace: `/ws`

## 目标仓库要求

服务不会克隆仓库，只会操作本地已有仓库。你需要：

1. 先把 GitHub Pages 仓库克隆到本地
2. 保证当前分支与 `CONTENT_GIT_BRANCH` 一致
3. 保证该仓库已配置 `origin`
4. 保证 push 后会触发该仓库自己的 GitHub Actions 部署

服务启动时会校验：

- `CONTENT_REPO_PATH` 存在且是 Git 仓库
- 文章目录和附件目录可用
- 当前分支正确
- 内容目录内没有未提交改动

## 环境变量

```env
NODE_ENV=development
APP_NAME=autopost
APP_HOST=0.0.0.0
APP_PORT=3000
APP_GLOBAL_PREFIX=api
APP_CORS_ORIGIN=*

CONTENT_REPO_PATH=D:/repos/my-pages-site
CONTENT_POSTS_DIR=content/posts
CONTENT_ASSETS_DIR=public/uploads
CONTENT_DAILY_NAME=daily
CONTENT_TIMEZONE=Asia/Shanghai
CONTENT_GIT_BRANCH=main
CONTENT_GIT_AUTHOR_NAME=autopost
CONTENT_GIT_AUTHOR_EMAIL=autopost@example.com
CONTENT_DEFAULT_TAGS=
CONTENT_DEFAULT_CATEGORIES=
CONTENT_DEFAULT_DRAFT=false
CONTENT_WATCH_ENABLED=false
CONTENT_WATCH_SOURCE_ROOT=D:/autopost-watch-source
CONTENT_WATCH_DEBOUNCE_MS=3000
CONTENT_WATCH_STABILITY_MS=1000
CONTENT_WATCH_POLL_INTERVAL_MS=1000
```

关键含义：

- `CONTENT_POSTS_DIR`: Markdown 文章目录，相对仓库根目录
- `CONTENT_ASSETS_DIR`: 附件目录，相对仓库根目录
- `CONTENT_DAILY_NAME`: 每日文章文件名中的固定 `{name}`
- `CONTENT_DEFAULT_TAGS`: 默认标签，逗号分隔
- `CONTENT_DEFAULT_CATEGORIES`: 默认分类，逗号分隔
- `CONTENT_WATCH_ENABLED`: 是否启用目录监听自动发布
- `CONTENT_WATCH_SOURCE_ROOT`: 监听根目录，服务会监控其中当天的 `YYYY-MM-DD` 子目录
- `CONTENT_WATCH_DEBOUNCE_MS`: 文件变化防抖窗口，单位毫秒
- `CONTENT_WATCH_STABILITY_MS`: 等待文件写入稳定的时间，单位毫秒
- `CONTENT_WATCH_POLL_INTERVAL_MS`: 文件稳定检测轮询间隔，单位毫秒

## 文章与附件写入规则

每日文章文件名格式：

```text
YYYY-MM-DD-{CONTENT_DAILY_NAME}.md
```

示例：

```text
2026-05-08-daily.md
```

附件目录格式：

```text
{CONTENT_ASSETS_DIR}/YYYY/MM/DD/
```

同一天的内容会追加到同一篇文章中，每次新增一个时间分节，例如：

```md
## 20:30:00 Evening Note
```

目录监听自动发布时，会把同一轮防抖窗口内的变化合并成一个分节，例如：

```md
## 20:30:00 Auto Publish
```

该分节默认不写正文，只写本轮变化文件对应的附件引用列表。

`frontmatter` 默认结构：

```yaml
---
title: "2026-05-08 daily"
date: "2026-05-08T20:30:00.000+08:00"
draft: false
tags:
  - "alpha"
categories:
  - "alpha"
---
```

## HTTP API

### 服务概览

```bash
curl.exe http://127.0.0.1:3000/api
```

### 健康检查

```bash
curl.exe http://127.0.0.1:3000/api/health
```

响应中除了基础状态外，还包含：

- `websocket`: WebSocket 网关状态
- `content`: 内容发布配置状态
- `watcher`: 目录监听状态，包括是否启用、当前监听目录、待处理变更数、最近一次自动发布时间和最近错误

### 上传内容

接口：

```text
POST /api/content/upload
```

请求字段：

- `file`: 必填，单文件
- `title`: 可选，当前内容标题
- `text`: 可选，正文文本
- `tags`: 可选，逗号分隔字符串或重复字段
- `categories`: 可选，逗号分隔字符串或重复字段
- `publishedAt`: 可选，ISO 时间字符串

Windows `curl.exe` 示例：

```bash
curl.exe -X POST http://127.0.0.1:3000/api/content/upload ^
  -F "file=@D:/tmp/cover.png" ^
  -F "title=Evening Note" ^
  -F "text=Uploaded from HTTP" ^
  -F "tags=alpha,beta" ^
  -F "categories=alpha,beta" ^
  -F "publishedAt=2026-05-08T20:30:00+08:00"
```

响应示例：

```json
{
  "articlePath": "content/posts/2026-05-08-daily.md",
  "assetPath": "public/uploads/2026/05/08/cover.png",
  "articleCreated": true,
  "sectionHeading": "## 20:30:00 Evening Note",
  "publishedAt": "2026-05-08T20:30:00.000+08:00",
  "source": "http",
  "git": {
    "branch": "main",
    "commitHash": "abcdef123456",
    "pushed": true
  }
}
```

## WebSocket API

当前使用 `Socket.IO` 协议，不是原生 `ws`。客户端需要使用 Socket.IO 客户端库。

连接地址：

```text
http://127.0.0.1:3000/ws
```

### 已支持事件

- `system.ready`
- `system.ping`
- `system.pong`
- `room.join`
- `room.joined`
- `room.leave`
- `room.left`
- `message.broadcast`
- `content.upload`
- `content.uploaded`
- `content.failed`

### 上传事件

客户端发送 `content.upload`：

```json
{
  "filename": "cover.png",
  "mimeType": "image/png",
  "contentBase64": "iVBORw0KGgoAAA...",
  "title": "Evening Note",
  "text": "Uploaded from WS",
  "tags": ["alpha", "beta"],
  "categories": ["alpha", "beta"],
  "publishedAt": "2026-05-08T20:30:00+08:00"
}
```

Node.js 示例：

```ts
import { io } from 'socket.io-client';
import { readFileSync } from 'node:fs';

const client = io('http://127.0.0.1:3000/ws');

client.on('connect', () => {
  const contentBase64 = readFileSync('D:/tmp/cover.png').toString('base64');

  client.emit('content.upload', {
    filename: 'cover.png',
    mimeType: 'image/png',
    contentBase64,
    title: 'Evening Note',
    text: 'Uploaded from WS',
    tags: ['alpha', 'beta'],
    categories: ['alpha', 'beta'],
    publishedAt: '2026-05-08T20:30:00+08:00',
  });
});

client.on('content.uploaded', (payload) => {
  console.log('uploaded', payload);
});

client.on('content.failed', (payload) => {
  console.error('failed', payload);
});
```

## 目录监听自动发布

当 `CONTENT_WATCH_ENABLED=true` 时，服务会在启动后自动启用目录监听。

### 监听目录规则

监听根目录由 `CONTENT_WATCH_SOURCE_ROOT` 指定，服务只监听当天日期目录：

```text
{CONTENT_WATCH_SOURCE_ROOT}/YYYY-MM-DD/
```

示例：

```text
D:/autopost-watch-source/2026-05-13/
```

服务会按 `CONTENT_TIMEZONE` 计算“今天”，并在跨天后自动切换到新的日期目录。

### 自动发布行为

- 只处理当天目录下的普通文件，不处理子目录
- 监听新增和修改事件
- 同一防抖窗口内的多次变化会合并为一次发布
- 同一个文件在窗口内被多次修改，只发布最终版本
- 已存在于监听目录、且自 watcher 启动后没有变化的文件不会自动补发
- 自动发布生成的文章路径、frontmatter、附件目录、Git 提交与 API 上传保持一致
- 自动发布的分节标题固定为 `Auto Publish`
- 自动发布默认不读取文件正文，只根据 MIME 类型插入附件引用

### 临时文件与频繁变化处理

为避免频繁写入时产生噪音，监听逻辑包含两层保护：

- 防抖：`CONTENT_WATCH_DEBOUNCE_MS` 时间窗内的多次事件只触发一次发布
- 写入稳定等待：`CONTENT_WATCH_STABILITY_MS` 配合轮询间隔，等待文件停止变化后再处理

同时会忽略常见临时文件，例如：

- `*.tmp`
- `~filename`
- `filename~`
- `~$filename`

### 自动发布结果

自动发布会调用与 API/WS 相同的发布链路，因此成功后同样会执行：

1. `git add`
2. `git commit`
3. `git push origin <branch>`

`source` 字段会标记为 `watch`。

## Markdown 生成规则

服务会根据 MIME 类型插入不同的 Markdown 引用：

- 图片：`![filename](relative-path)`
- 音频：`[audio: filename](relative-path)`
- 视频：`[video: filename](relative-path)`
- 其他文件：`[filename](relative-path)`

如果同一天上传同名附件，服务会自动重命名，避免覆盖旧文件。

## Git 提交与部署

每次上传成功后会自动执行：

1. `git add`
2. `git commit`
3. `git push origin <branch>`

默认 commit message：

```text
content: update daily post for YYYY-MM-DD
```

如果 push 成功，目标 GitHub Pages 仓库自己的 GitHub Actions 会继续执行部署。

## 开发命令

```bash
npm run start
npm run start:dev
npm run build
npm run typecheck
npm run lint
npm run test
npm run test:e2e
```

## 测试状态

当前已验证：

- HTTP 上传并写入每日文章
- WebSocket base64 上传入口
- 目录监听后自动批量发布
- 目录频繁变化时的防抖与最终版本发布
- frontmatter 生成
- `tags` / `categories` 写入
- 附件重名自动重命名
- 本地 Git commit / push 整链路
