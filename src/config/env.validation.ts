import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  APP_NAME: Joi.string().default('autopost'),
  APP_HOST: Joi.alternatives()
    .try(
      Joi.string().hostname(),
      Joi.string().ip({ version: ['ipv4', 'ipv6'] }),
    )
    .default('0.0.0.0'),
  APP_PORT: Joi.number().port().default(3000),
  PORT: Joi.number().port().optional(),
  APP_GLOBAL_PREFIX: Joi.string().default('api'),
  APP_CORS_ORIGIN: Joi.string().default('*'),
  CONTENT_REPO_PATH: Joi.string().required(),
  CONTENT_POSTS_DIR: Joi.string().required(),
  CONTENT_ASSETS_DIR: Joi.string().required(),
  CONTENT_DAILY_NAME: Joi.string().default('daily'),
  CONTENT_TIMEZONE: Joi.string().default('Asia/Shanghai'),
  CONTENT_GIT_BRANCH: Joi.string().default('main'),
  CONTENT_GIT_AUTHOR_NAME: Joi.string().default('autopost'),
  CONTENT_GIT_AUTHOR_EMAIL: Joi.string()
    .email()
    .default('autopost@example.com'),
  CONTENT_DEFAULT_TAGS: Joi.string().allow('').default(''),
  CONTENT_DEFAULT_CATEGORIES: Joi.string().allow('').default(''),
  CONTENT_DEFAULT_DRAFT: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),
  CONTENT_WATCH_ENABLED: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),
  CONTENT_WATCH_SOURCE_ROOT: Joi.alternatives().conditional(
    'CONTENT_WATCH_ENABLED',
    {
      is: true,
      then: Joi.string().required(),
      otherwise: Joi.string().allow('').default(''),
    },
  ),
  CONTENT_WATCH_DEBOUNCE_MS: Joi.number().integer().min(100).default(3000),
  CONTENT_WATCH_STABILITY_MS: Joi.number().integer().min(0).default(1000),
  CONTENT_WATCH_POLL_INTERVAL_MS: Joi.number().integer().min(100).default(1000),
});
