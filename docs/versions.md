# FC-001 工程基线

2026-12-19 在 Windows 上核对。工程版本为 0.1.0，独立于上级目录的配送项目。构建和启动命令见 code_artifact.md 第 10.3 节。

| 范围 | 已核对的版本 |
| --- | --- |
| 构建环境 | Oracle JDK 21.0.10、Maven Wrapper 3.3.4、Maven 3.9.16、Node 24.15.0、npm 11.12.1 |
| Maven 插件 | Enforcer 3.6.2、Compiler 3.14.1、Surefire 3.5.6、Spring Boot 4.0.11 |
| 依赖管理 | Spring Boot 4.0.11、Spring Cloud 2025.1.6、Spring Cloud Alibaba 2025.1.0.0 |
| 网关 | Gateway Server WebFlux 5.0.6、LoadBalancer 5.0.6、Reactor Netty HTTP 1.3.10 |
| 业务服务 | Spring Web MVC 7.0.12、Tomcat 11.0.30 |
| 两端共用 | Spring Security 7.0.10、Actuator 4.0.11 |
| 独立兼容性测试 | Nacos Client 3.1.1、MyBatis-Plus 3.5.19、springdoc 3.0.3 |
| 前端 | Vue 3.5.48、Vue Router 5.7.6、Pinia 4.1.1、Element Plus 2.14.10、TypeScript 6.0.3、Vite 8.4.4 |

## 复核方法

在 flashcharge 根目录执行。依赖树写入各模块的 target 目录，clean 后须重新生成。独立兼容性工程继承同一个父 POM，两个互斥的 Web 技术栈分别测试。

```powershell
.\mvnw.cmd -B dependency:tree "-Dscope=runtime" "-DoutputFile=target/runtime-tree.txt"
.\mvnw.cmd -B -f tests/compatibility/pom.xml -Pgateway test
.\mvnw.cmd -B -f tests/compatibility/pom.xml -Pmvc test
npm --prefix flash-web ls --depth=0
```

本次两项离线兼容性测试均通过。网关运行时依赖树没有 MVC、JDBC、MyBatis 和 HikariCP。业务服务只引入当前健康检查需要的 Web、Security 和 Actuator，公共模块的 Security 依赖为可选。flash-api 预留契约位置，暂未定义业务 DTO。

本轮没有运行真实 Nacos 或数据库。容器镜像摘要、五库权限及迁移记录随 FC-002、FC-003 补齐。真实 Nacos 复测按 FC-008 执行。

## 本机验收记录

| 检查 | 结果 |
| --- | --- |
| Wrapper clean verify | 9 个项目全部构建成功。GatewayHealthTest、UserHealthTest 各通过 1 项，覆盖转发路径、探针和拒绝访问。flash-api 暂无契约，打包会提示空 JAR |
| node deploy/local.mjs --all --check | 8080 和 8101～8105 六处 readiness 均为 UP，网关访问用户服务返回 UP，检查后进程退出 |
| 重复启动 | 8101 已被占用时退出码为 1，原服务保持可用 |
| 前端 | npm ci、vue-tsc、Vite 构建通过。Chrome 首次打开与手动重试均通过 5173 → 8080 → 8101 返回 HTTP 200。后端停止时页面显示失败 |

## FC-004 / FC-005 登录与权限验收

2026-12-19 使用本机已安装的 MySQL 8.0.46 和 Redis 7.0.15 完成联调。手册中的 MySQL 8.4、Redis 8 组合仍待验证。操作及配置说明见 [登录与网关鉴权联调](auth.md)。

- Maven Wrapper clean verify 通过 9 个项目，公共模块 7 项、网关 2 项、用户服务 10 项测试通过。前端类型检查与生产构建通过。
- Flyway V1 在 flash_user 和 flash_user_test 成功迁移，测试库重复启动无需迁移。两库运行账号互相查询均被拒绝。
- 六个服务通过就绪检查。隔离端口 18081、18101 的双账号冒烟覆盖车主注册、角色自选拒绝、幂等冲突、令牌验签、身份头清理、跨用户注销拒绝、凭据轮换与注销。
- 实际冻结测试账号并递增 token_version 后，查询本人和刷新均返回 401，账号活动会话数为 0。
- Chromium 经 Vite 验证注册、登录、个人中心、刷新、注销。模拟过期验证退出时仅刷新一次，旧会话的退出不会清空后续登录。
