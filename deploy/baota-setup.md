# Linux / 宝塔部署

本地后台：http://127.0.0.1:8000/admin/ 。线上后台：https://zhirencasting.cc/admin/ 。
Git 仓库：https://github.com/Wmengbing/zhiren-mini 。代码、数据库和上传素材需要分别迁移。

## 1. 拉取代码与配置

建议 PHP 8.2、MySQL 5.7 或 8.x、Node.js 22、Composer 2、Nginx。宝塔安装 Node.js 后，还需在「网站 → Node 项目」选择命令行版本；新终端中确认 `node -v` 与 `npm -v` 均可用。
PHP 需要 pdo_mysql、mbstring、fileinfo、curl、openssl、zlib；启用 proc_open 供 Composer 使用。
在宝塔添加 API 网站，部署目录例如 /www/wwwroot/default/zhiren-mini。
网站“运行目录”必须设置为 /api/public，并将项目目录加入 PHP open_basedir，保证 vendor 与 .env 可被 PHP 读取。
禁止将项目根目录设为可公开下载的站点目录。

~~~bash
git clone https://github.com/Wmengbing/zhiren-mini.git /www/wwwroot/default/zhiren-mini
cd /www/wwwroot/default/zhiren-mini
cp api/.env.production.example api/.env
chmod 600 api/.env
# 编辑 .env，填写服务器数据库账号、密码和 SITE.PUBLIC_BASE_URL=https://zhirencasting.cc
# APP_DEBUG 和 APP_TRACE 保持 false
cd api
composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
~~~

在 DNS 控制台为 zhirencasting.cc 添加指向服务器公网 IP 的 A 记录，并在宝塔绑定该域名、申请 HTTPS 证书。
在宝塔创建专用数据库账号，权限限于项目数据库。
API 与后台同域名：/api/v1/ 为接口，/admin/ 为后台。
HTTPS 证书由宝塔申请，参考 nginx.conf.example 设置路由、后台静态目录与安全规则。
示例已填写 zhirencasting.cc 和 /www/wwwroot/default/zhiren-mini；按实际安装位置核对项目路径、证书路径与 PHP-FPM socket。不要直接覆盖宝塔整份网站配置。
ThinkPHP 6 的 API 路由需在 Nginx 中传入路径参数：`try_files $uri $uri/ /index.php?s=$uri&$query_string;`。若 `/index.php?s=/api/v1/health` 正常而 `/api/v1/health` 返回 404，请检查此规则。

## 2. 导入当前真实业务数据

本地 deploy/private/ 文件不进入 Git。将数据库备份与 uploads.tar.gz 单独通过 SFTP 上传。
备份含管理员密码哈希和可能的客户信息，请放到网站运行目录之外。
首次还原请使用**空数据库**，不要先执行 schema.sql，也不要先跑 migrate.php。

~~~bash
cd /www/wwwroot/default/zhiren-mini/api
php bin/restore-database.php /安全目录/database.json.gz
php bin/migrate.php
cd ..
tar -xzf /安全目录/uploads.tar.gz -C api/public
chown -R www:www api/runtime api/public/uploads
chmod -R u=rwX,g=rX,o= api/runtime api/public/uploads
~~~

restore-database.php 会拒绝覆盖已有数据库；已有库请备份并另建空库恢复。
只恢复来自本项目工具的可信备份文件。会话与登录失败计数不会迁移。
schema.sql 用于从零安装；本次上线应还原实际备份，保留公司资料、116 款产品及现有编辑。
已有数据库完成一次性素材路径迁移，不会重导官网或覆盖产品名称：

~~~bash
cd /www/wwwroot/default/zhiren-mini/api
php bin/backup-database.php
php bin/normalize-media-paths.php
# 检查预览数量后应用：
php bin/normalize-media-paths.php --apply
~~~

迁移后数据库中的本站图片与视频地址是 `/uploads/...`，接口仍返回可供小程序访问的完整 HTTPS 地址。以后换域名只需修改 `api/.env` 的 `SITE.PUBLIC_BASE_URL`，无需重新运行导入脚本或修改数据库；外部素材地址不受影响。

### 更新为新官网内容（2026-11-11）

新官网资料快照随 Git 提交。服务器已有旧官网数据时，先在宝塔备份数据库，再执行：

~~~bash
cd /www/wwwroot/default/zhiren-mini
git status --short
git pull --ff-only origin main
cd api
php bin/import-jxzrcasting.php
# 核对预览与宝塔备份后执行：
php bin/import-jxzrcasting.php --apply
~~~

`git status --short` 应为空；若服务器存在未提交改动，先核对来源，不要强行清理。导入后应有 8 个上架分类、92 款上架产品和 15 篇资讯。脚本会把 113 张随仓库提交的图片复制到 `api/public/uploads/jxzrcasting/`，数据库保存相对路径；需要 PHP 用户对上传目录有写权限。现有咨询记录保留，所关联的旧产品下架归档。旧视频与证书继续使用现有上传文件，因此不要删除 `api/public/uploads/official-site/`。本次未修改后台前端代码，无需重新构建后台。

## 3. 构建后台与小程序

~~~bash
cd /www/wwwroot/default/zhiren-mini/admin
npm ci --include=dev --include=optional --no-audit --no-fund
npm run build
~~~

Nginx 将 /admin/ 映射到 admin/dist/。修改源码后需要重新 build；日常打开后台不需要编译。
管理后台由 Nginx 提供构建后的静态文件，不需要在宝塔中创建 Node 项目或长期启动 Vite。Node.js 只用于执行构建命令。
保留 composer.lock、package-lock.json，以相同依赖版本部署。
小程序在开发电脑上传发布，不在 Linux 服务器运行。
小程序体验版和正式版默认使用 https://zhirencasting.cc，开发版仍使用 http://127.0.0.1:8000。
如需调整开发地址，可复制 miniprogram/config.local.example.js 为 miniprogram/config.local.js，修改 developmentApiBase；productionApiBase 可以覆盖默认正式域名。
本机配置不进入 Git。正式环境不接受 HTTP 或 localhost 覆盖地址。
在微信后台配置实际使用的合法域名，发布前开启开发工具“校验合法域名”，真机验证图片、视频、详情和咨询表单。

## 4. 备份和更新

在宝塔计划任务中每天执行：

~~~bash
BACKUP_DIR=/www/backup/zhiren-mini /bin/bash /www/wwwroot/default/zhiren-mini/deploy/backup.sh
~~~

备份目录应只允许备份管理人员读取，并定期复制到另一台机器/对象存储。脚本不自动删除旧备份，请按磁盘容量制定保留策略。
恢复演练使用单独的空数据库。
首次部署完成后，更新代码在服务器执行：

~~~bash
cd /www/wwwroot/default/zhiren-mini
bash deploy/update.sh
~~~

脚本会检查工作区、备份当前数据库、拉取 main 分支、安装锁定依赖、运行数据库迁移并构建后台；任何步骤失败都会停止。
它不会自动丢弃服务器上的源码改动，也不会覆盖被 Git 忽略的 .env、上传素材和本机配置。
终端的 PHP 命令应使用与网站相同的 PHP 版本。首次空库安装仍按前面的还原步骤进行。
如果启用 PHP OPcache，更新后在宝塔重载 PHP-FPM。
生产入口使用 Nginx 与 PHP-FPM，不运行 start-local.cmd 或 php -S。

## 5. 验收

- /api/v1/health 正常，首页、产品分页、搜索与咨询提交正常。
- /.env、/api/.env、/.git/config、/composer.json 均不可下载。
- 后台登录、修改密码、注销所有登录、产品多图及视频维护正常。
- 视频拖动播放正常，原始素材与 optimized 缩略图均已迁移。
- API 响应中的素材 URL 无 127.0.0.1 或 localhost。
- 换用独立数据库密码，并在后台修改管理员密码。

原始大视频保留。当前播放为用户展开并点击后加载；访问量增加时可转码并迁移到 COS/CDN。
