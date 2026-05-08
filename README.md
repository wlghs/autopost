# autopost

基于 `NestJS + TypeScript` 的内容发布服务，用于接收文件和文本内容，写入本地克隆的 GitHub Pages 仓库，并自动 `git add / commit / push`，由目标仓库现有的 GitHub Actions 完成部署。

## 功能概览

- HTTP 上传文件：`multipart/form-data`
- WebSocket 上传文件：`Socket.IO + base64`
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
```

关键含义：

- `CONTENT_POSTS_DIR`: Markdown 文章目录，相对仓库根目录
- `CONTENT_ASSETS_DIR`: 附件目录，相对仓库根目录
- `CONTENT_DAILY_NAME`: 每日文章文件名中的固定 `{name}`
- `CONTENT_DEFAULT_TAGS`: 默认标签，逗号分隔
- `CONTENT_DEFAULT_CATEGORIES`: 默认分类，逗号分隔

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
- frontmatter 生成
- `tags` / `categories` 写入
- 附件重名自动重命名
- 本地 Git commit / push 整链路
