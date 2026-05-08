const baseUrl = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000';
const apiPrefix = process.env.SMOKE_API_PREFIX ?? 'api';
const endpoint = `${baseUrl.replace(/\/$/, '')}/${apiPrefix.replace(/^\/|\/$/g, '')}/content/upload`;
const now = new Date();
const marker = now.toISOString();

const pngBuffer = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlH0S8AAAAASUVORK5CYII=',
  'base64',
);

const formData = new FormData();
formData.append(
  'file',
  new Blob([pngBuffer], { type: 'image/png' }),
  `smoke-${now.getTime()}.png`,
);
formData.append('title', 'HTTP Smoke Test');
formData.append(
  'text',
  `This post was created by the autopost smoke test at ${marker}.`,
);
formData.append('tags', 'smoke,http');
formData.append('categories', 'smoke,http');
formData.append('publishedAt', marker);

const response = await fetch(endpoint, {
  method: 'POST',
  body: formData,
});

const responseText = await response.text();
/** @type {unknown} */
let responseBody = responseText;

try {
  responseBody = /** @type {unknown} */ (JSON.parse(responseText));
} catch {
  responseBody = responseText;
}

if (!response.ok) {
  console.error('Smoke test failed.');
  console.error({
    endpoint,
    status: response.status,
    body: responseBody,
  });
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      endpoint,
      request: {
        title: 'HTTP Smoke Test',
        publishedAt: marker,
        filename: `smoke-${now.getTime()}.png`,
      },
      response: responseBody,
    },
    null,
    2,
  ),
);
