# Koa 独立站怎么用 koa-views 和 EJS 公共布局安装 ChatDet 网站聊天组件并测试首条消息？中间件顺序、静态资源、缓存、CSP 与移动端验收教程

Koa 是 Node.js 里比较轻量的 Web 框架，很多外贸独立站、产品目录站和轻量后台会直接用它写路由，再用 `koa-views` 配合 EJS 输出页面。EJS 本身没有像 Rails 或 Laravel 那样固定的 layout 语法，通常通过 `include` 把页头、页脚和公共脚本抽成片段。要把 [ChatDet 官网](https://www.chatdet.net/?utm_source=fliskpages&utm_medium=article&utm_campaign=chatdet-koa-ejs-install-r229) 的网站聊天组件装进这种站点，关键是让公共片段只被引入一次、脚本在所有路由都能加载，同时不影响静态资源和缓存。下面按目录、依赖、模板、路由、CSP、部署和验收逐步说明。

**一、先确认 Koa 项目的目录和中间件顺序**

一个常见的 Koa + EJS 项目会有 `app.js` 或 `server.js`、`routes/`、`views/`、`public/` 和 `package.json`。`views/` 放页面模板，例如 `views/home.ejs`、`views/product.ejs` 和 `views/partials/header.ejs`；`public/` 放样式、脚本和图片；路由用 `koa-router` 或项目自己的路由模块。Koa 的中间件是洋葱模型，先注册的中间件先进入、后退出，所以静态资源、模板引擎和路由的注册顺序要清楚。

建议的顺序是：错误处理、日志、静态资源、模板引擎、路由。`koa-static` 放在模板引擎前面，让浏览器请求 `/styles.css`、`/app.js` 时直接返回静态文件，不必经过路由；`koa-views` 放在路由前面，保证路由里的 `ctx.render` 能找到 `views` 目录。不要把 `koa-views` 放到路由后面，否则 `ctx.render` 还不存在，页面会直接 404 或报方法不存在。

**二、安装依赖并注册 koa-views、koa-static**

在项目根目录安装运行依赖，例如 `npm install koa koa-views koa-static koa-router ejs`。如果项目使用 `pnpm` 或 `yarn`，换成对应命令即可。打开 `app.js`，确认入口文件里已经创建 `const app = new Koa()`，再按下面的思路注册中间件：先 `const views = require('koa-views')` 和 `const serve = require('koa-static')`，然后 `app.use(serve(path.join(__dirname, 'public')))`，再 `app.use(views(path.join(__dirname, 'views'), { extension: 'ejs' }))`。路径拼接要用 `path.join(__dirname, ...)`，不要在 Windows 上直接写反斜杠字符串。

如果项目已经接入 `koa-router`，把路由注册放在模板引擎之后；如果项目有自定义错误页，错误处理中间件放最前面，但错误页的 `ctx.render` 需要保证 `koa-views` 已经注册。不要把 `views` 注册写成全局变量，也不要在每个路由文件里重复注册一次模板引擎。`koa-views` 的 `extension: 'ejs'` 表示 `ctx.render('home')` 会自动找 `views/home.ejs`，这样路由代码更简洁。

**三、在 EJS 公共片段中放入 ChatDet 脚本**

EJS 最稳妥的公共布局方式是片段引入：在 `views/partials/` 下新建 `chatdet.ejs`，把 ChatDet 后台复制的网站聊天组件代码原样放进去。代码通常是一段带 `src` 的 `<script>` 标签，或者一段内联脚本。不要自行改动脚本地址、`id`、`data-*` 属性或初始化参数；后台给出的代码是什么，就保留什么。脚本建议放在 `<body>` 末尾，页脚和业务脚本之后，避免阻塞首屏 HTML 解析。

然后在公共模板里引入这个片段。如果使用 `views/partials/footer.ejs`，可以在 footer 末尾写 `<%- include('chatdet') %>`；如果页面模板直接包含，则写 `<%- include('partials/chatdet') %>`。EJS 的 `include` 路径是相对于当前模板文件的，所以从 `partials/footer.ejs` 引用同目录文件时只写 `chatdet`，从 `views/home.ejs` 引用时写 `partials/chatdet`。注意要用 `<%-` 而不是 `<%=`，否则 HTML 会被转义，脚本只会显示成文字。

页面模板建议保持清楚的结构：`views/partials/header.ejs` 输出 `<head>` 和页头导航，`views/home.ejs` 输出正文，`views/partials/footer.ejs` 输出页脚并引入聊天片段。不要在 `header.ejs`、`footer.ejs` 和每个页面里同时粘贴脚本；如果同一个页面引入两次，控制台可能出现重复初始化，页面右下角出现两个聊天按钮，或者欢迎语弹出两次。

**四、页面路由如何渲染并避免重复加载**

路由里用 `await ctx.render('home', { title: '企业独立站' })` 渲染页面。`ctx.render` 会把模板和数据的输出写到 `ctx.body`，所以不要在调用 `ctx.render` 后再手动给 `ctx.body` 赋值，否则前面的渲染结果会被覆盖。如果模板里还需要当前路径、语言或站点配置，可以把这些字段一起放进第二个参数，但不要传递敏感配置或后台密钥。

如果项目有多套布局，例如中文站和英文站各有一套 footer，只要两套 footer 都只引入一次 `chatdet` 片段即可；如果某些页面不需要聊天组件，例如后台登录页、订单支付页或打印页，不要在公共 footer 里强行输出，可以单独使用另一个不含聊天脚本的布局，或者在渲染时传入 `showChat` 变量，在 footer 里用条件判断只输出一次。不要让“隐藏聊天按钮”变成“脚本加载两次”，隐藏和加载控制应分开处理。

**五、CSP、HTTPS 和反向代理注意事项**

Koa 项目常部署在 Nginx、Caddy 或云容器后面。先确认站点对外是 HTTPS，页面引用的组件脚本和接口地址也是 HTTPS，避免混合内容被浏览器拦截。如果项目用了 `koa-helmet` 或手写 `Content-Security-Policy`，要按 ChatDet 后台提供的安装说明，把组件脚本域名、接口域名、图片域名和 iframe 来源分别加入 `script-src`、`connect-src`、`img-src`、`frame-src` 和 `style-src`。具体域名以浏览器控制台被拦截的请求为准，不要图省事直接写 `*`。

如果 Nginx 做了反向代理，要保留 `Host` 和 `X-Forwarded-Proto`，让 Koa 知道外部协议和域名；如果开启了 `X-Frame-Options` 或 `frame-ancestors`，要确认不会挡住聊天组件自己使用的 iframe，只放行组件需要的来源，不要全局放开。改完 CSP 后用无痕窗口打开首页和产品页，看 Console 是否还有 CSP 拦截，再决定是否调整。

**六、本地启动、生产部署和缓存刷新**

本地开发时按 `package.json` 的脚本启动，例如 `npm run dev` 或 `node app.js`。修改 EJS 后先确认模板没有语法错误，再访问首页、产品页和一个内页，确认聊天脚本只在页面底部出现一次。`koa-views` 如果在生产环境启用了模板缓存，修改 EJS 后要重启 Node 进程或按项目方式清缓存；`koa-static` 和 Nginx 也可能缓存静态文件，发布后要确认浏览器拿到的是新页面。

部署后先看响应头，确认 HTML 和静态资源的状态码、缓存策略和重定向正确。然后硬刷新页面，在开发者工具 Network 面板过滤组件脚本，确认只请求一次且返回 200；如果项目有 CDN，等待 CDN 刷新或主动清 HTML 缓存。注意不要在保存了旧缓存的页面里判断聊天组件是否生效，先从无痕窗口和移动端网络各测一遍。

**七、首条消息与移动端验收**

验收分三步。第一步，打开无痕窗口访问首页，点击右下角聊天入口，确认窗口能打开、欢迎语正常、没有两个气泡重叠。第二步，发送一条测试消息，例如“你好，我想了解这款产品”，确认收件箱收到会话、来源页面和访问页面显示正确、客服回复后访客端能实时看到；再测试一次快捷回复或翻译，确认中文和客户语言方向正确。第三步，用 375 像素左右的移动端视口访问首页、产品页和文章页，检查聊天按钮没有被底部导航挡住、输入框可以正常输入、关闭按钮可以点击、页面没有被锁死滚动。

如果首页正常但产品页没有聊天组件，先检查产品页是否引用了正确的 footer 片段；如果出现两个聊天按钮，检查 header、footer 和页面模板是否重复引入；如果收件箱收不到测试消息，先看 Network 和 Console 的脚本与接口报错，再核对组件地址、站点域名和渠道状态。以上都确认后，再把模板和路由修改提交到代码仓库。需要核对当前组件代码和渠道能力，可以查看 [ChatDet 官网](https://www.chatdet.net/?utm_source=fliskpages&utm_medium=article&utm_campaign=chatdet-koa-ejs-install-r229) 的最新安装说明。
