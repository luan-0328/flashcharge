# 闪充到家项目开发手册

> FlashCharge · V1.4 工程骨架 · 本地启动见 10.3，其余业务按里程碑实现。尚无上线服务或实测性能数据。

**项目目标**　让一位停在安全位置的车主，从请求应急补电到拿到明细账单，能够随时知道谁来、何时到、已充多少、应付多少。即使两名司机同时接单、服务重启或消息重复，也能查清订单、资金和电量的去向。

**首个完整场景**　同一服务商的两台合格车辆参与一笔 20 kWh 救援。车主预付 50 元，司机交付 12.6 kWh 后提前结束，车主实付 38.90 元，收到 11.10 元模拟退款。车辆可接单，冻结电量归零，整条链路能按订单号追溯。

**工作目录**　全部新增源码、脚本、配置样例、测试、设计和运行说明均放在 `D:\code\alibaba\flashcharge` 内。以本文件为规范源，离线阅读版由它生成。章节内的表名、路径、端口和工期是开发约定。发生变更时同步更新相关接口、用例和版本记录。

**阅读顺序**　技术架构见第 3 章，环境与版本见第 10 章，排任务看第 12 章，联调查第 8、9 章，处理故障查第 5、6、10 章，验收用第 11 章的固定样本。离线版按 / 搜索。更新 README 后，按 `docs/build.mjs` 文件头说明生成阅读版。

## 01　交付范围与产品决策

### 1.1 首发用户与场景

首发试点限定单城市、单服务商一张订单、国标直流接口、已停稳且允许作业的停车点。一个运营平台可管理多个服务商。司机携带绑定的移动充电车上门，车主按预估上限预付，系统按本次实际交付结算。演示使用虚构人员、模拟轨迹、模拟充电和模拟支付。现场作业、道路救援资质、真实设备控制及真实资金清算均不在 V1 交付范围。

| 角色 | 首要任务 | 完成标志 |
|---|---|---|
| 车主 | 选车、标记位置、查看报价、支付、等待、结束充电 | 可查充电明细与退款结果 |
| 司机 | 绑定车、上线、接邀、出发、签到、充电、报障 | 任务结束且车辆资源正确释放 |
| 服务商 | 维护站点、车辆、司机资格和运营状态 | 可解释每辆车为什么可接或不可接 |
| 平台管理员 | 查看异常、对账、恢复失败环节 | 每次干预有操作者、原因、前后状态和证据 |

首发账号按单一角色登录，服务商和司机由平台邀请或种子数据创建。禁止注册请求自选高权限角色。车主可登记多辆车，每辆车同一时刻只允许一笔未结束的救援。

### 1.2 版本取舍

| 级别 | 内容 | 取舍理由 |
|---|---|---|
| P0 首发必交 | 四角色基本页面、报价预付、自动派单、抢单、到达确认、模拟计量、退款、资源释放、异常恢复 | 完成一笔服务并能处理失败 |
| P0 首发必交 | 单点地图或坐标夹具、救援位置更新、进度推送及断线恢复、调度决策记录 | 车主能跟踪，运营能解释 |
| P1 完成主线后 | 路网 ETA 对比、积分评价、司机故障后自动改派、服务商收益报表 | 先用实际样本判断收益 |
| 暂缓 | 购物车、多单拼车、商户逐单审核、秒杀、优惠券、补差价、跨城、设备协议、真实支付 | 与首发应急救援闭环无直接依赖 |

**首发业务决策**　服务商预先开放站点并接受平台统一费率，用户选择补电量，平台自动匹配合格车辆。报价不绑定一家店，成交时记录实际服务商。首版不对里程、时段额外收费，车辆调度变化不会改价。预付余额不足以支持继续充电时停止，V1 不产生欠款。

### 1.3 差异化功能

1. **可解释派单**。司机能看到订单距离、需求电量和邀请有效期。运营能回看每轮半径、过滤原因、排序依据、选中车辆与最终到达时间。车主只看到是否匹配成功及预计到达范围。
2. **三项对账**。每笔订单关联收退款、充电会话、车辆电量流水。异常页明确显示哪一项不平、最后一次成功步骤以及允许执行的修复动作。
3. **可重放演示**。固定一组车辆、时间和位置，复现最近车辆电量不足、两人抢单、充电中重启、结算消息重复。模拟时钟与生产计费逻辑隔离，录屏和面试演示可重复。

### 1.4 怎么判断成功

| 指标 | 定义 | 首发验收 |
|---|---|---|
| 重复分配数 | 同单多有效绑定、同司机或同车多有效任务 | 并发测试为 0 |
| 账单差额 | 已收分 − 成功退款分 − 最终应收分 | 每笔终态订单等于 0 |
| 电量差额 | 期初 Wh + 补能 Wh − 实际交付 Wh − 期末 Wh | 测试批次每辆车等于 0 |
| 自动恢复 | 中断解除后未完成任务重新推进 | 常规单次故障在两轮补偿扫描内重试，不可判定项进入异常队列 |
| 调度质量 | 首轮有候选比例、成功接单时间、拒绝原因分布 | 用同一批样本比较两种策略，报告样本数及原始值 |

## 02　用户旅程与页面验收

### 2.1 车主操作

1. 登录后选择车辆。没有档案时先补车型、接口、可用电池容量。输入当前电量百分比，确认车已停稳、停车点可进入。高风险地点提示联系专业道路救援，禁止自动派车。
2. 选择定位或拖动标记，填写停车区、柱号等补充说明。定位失败可手填选点，地图密钥缺失时本地演示允许选预置坐标。明确展示坐标来源和精度限制。
3. 选 10、20、40 kWh，展示当前可补上限、附近合格车数量、费率、预付上限和报价倒计时。无合格车时不收款，可刷新或修改需求。
4. 支付后跳转救援进度。等待超出展示时间时查询权威快照，不自动再发支付。派单无果显示全额退款进度。
5. 接单后展示司机脱敏称呼、车辆尾号、预计时间、位置更新时间。到达后显示一次性确认码。充电时展示累计 kWh、已用时、当前功率、预计实付，允许提前结束。
6. 结束页展示预付、实际充电量、服务费、电费、退款及状态时间线。退款异常保留订单和工单入口，不将“退款处理中”显示为已到账。

### 2.2 各端最小页面清单

| 页面 | 必要操作与字段 | 空态、异常或权限要求 |
|---|---|---|
| 公共登录与个人中心 | 注册、登录、刷新、退出、角色菜单 | 冻结后拒绝刷新，清除敏感缓存 |
| 车主车辆与地址 | 新增、编辑、停用、设默认 | 订单引用历史快照，修改档案不改原单 |
| 车主呼叫与报价 | 位置、接口、目标量、服务范围、预付 | 坐标无效、电量超限、无车、报价过期 |
| 车主订单与账单 | 支付、取消、跟踪、确认码、结束、明细 | 刷新恢复，重复提交复用同一业务键 |
| 司机工作台 | 绑定、上线、心跳、邀请列表、接单 | 过期邀请禁用，状态变更重新查询 |
| 司机任务 | 出发、导航、到达、输入确认码、启动、停机、报障 | 定位过期不能签到，报障必须选原因 |
| 服务商运力台 | 站点开关、司机资质、车辆、电量、绑定、补能 | 执行中禁止改绑和手工改余额 |
| 运营调度记录 | 按单号查每轮时间、候选、拒绝原因、最终归属 | 禁止跨租户读取司机联系方式 |
| 运营异常处理 | 按单号对账、领取、重试、核验关闭 | 无证据禁止强制完成，重复点击幂等 |

### 2.3 取消与救助边界

| 时点 | 允许发起人 | 业务后果 |
|---|---|---|
| 未支付 | 车主、超时任务 | 关闭，无退款，无车辆占用 |
| 已付待分配 | 车主、调度到期 | 取消，全退，封闭尚未确认的占用 |
| 已接单至到达 | 车主、司机故障、平台 | 首版均全退，归还预占，故障车转维修；车主可重新下单 |
| 已请求启动 | 系统恢复流程 | 禁止普通取消。先确认是否已产生会话，再停止或回滚启动 |
| 充电中 | 车主、当前司机、自动达标、设备异常 | 走结束计量流程，按可信交付量结算；无可信终值进入核验 |
| 已完成或已取消 | 原请求重放 | 返回原结果，不能再次退款或扣电 |

## 03　技术架构与服务边界

**技术主线**　Java 21 LTS、Spring Boot 4.0.11、Spring Cloud 2025.1.6、Spring Cloud Alibaba 2025.1.0.0、Nacos 3.1.1、Vue 3 和 TypeScript。采用五个业务服务加一个网关。网关处理连接与认证，业务服务各自提交 MySQL 本地事务，RabbitMQ 传递需要可靠处理的事实，Redis 负责可重建的高频位置数据。

**选型口径**　优先选择仍有社区维护、可通过官方依赖清单对齐、团队能独立排障的稳定技术线。每个场景只设一套默认实现。Java 核心组合由根 pom.xml 管理，tests/compatibility/pom.xml 继承同一版本配置，具体检查步骤见 10.2。其他组件按 M0 联调结果锁定。

### 3.0 技术架构总览

| 层次 | 组成 | 信息流与约束 |
|---|---|---|
| 四端应用 | Vue 3 · TypeScript · Vite | 车主与司机优先适配手机，服务商与运营优先适配桌面 |
| 接入层 | Nginx · Spring Cloud Gateway | 同源 HTTPS 与 WSS，路由、身份校验、限流及追踪 |
| 业务层 | user · fleet · order · dispatch · charging | 各服务只写本域，订单服务裁决分配，充电服务提供唯一终值 |
| 服务通信 | HTTP Service Clients · RabbitMQ | 查询与立即决议走 HTTP，已发生的业务事实异步发布 |
| 数据层 | MySQL · Redis | 五个独立业务库，一个隔离的 Redis 环境，位置缓存可重建 |
| 运行保障 | Nacos · Compose · Actuator · Micrometer | 服务注册与配置、组合部署、健康检查、指标与关联日志 |

### 3.1 服务、数据与约束

| 服务 | 端口 / 库 | 唯一写入权 | 对外承诺 |
|---|---|---|---|
| gateway-service | 8080 / 无业务库 | 无业务事实 | 统一入口、令牌检查、路由、限流、追踪 |
| user-service | 8101 / flash_user | 账号、角色、车主车辆与地址 | 返回已校验归属的档案快照 |
| fleet-service | 8102 / flash_fleet | 服务商、站点、司机、救援车、绑定、电量及位置 | 判断资格、占用与释放、提供候选车 |
| order-service | 8103 / flash_order | 报价、订单、最终分配、收退款、费用明细 | 决定谁接了哪一单以及最终应收 |
| dispatch-service | 8104 / flash_dispatch | 调度轮次、候选、邀请、抢单尝试 | 决定通知谁、何时结束本轮，协调抢单 |
| charging-service | 8105 / flash_charging | 会话、计量、暂停恢复、最终读数 | 只生成一份不可重复计费的终值 |

五个业务库可部署在一个 MySQL 实例。为每个服务分别授权，禁止跨库 JOIN、跨服务复用 Mapper 或持有数据库锁等待 HTTP。跨域查询使用 DTO、快照或事件。管理员查询通过各服务只读接口聚合，不能直接改库。车主车辆与移动充电车分别使用 `ownerVehicleId` 和 `rescueVehicleId`。

### 3.2 调用关系

```text
车主 / 司机 / 服务商 / 运营
          │ HTTPS、WSS
       gateway
          ├─ user ────────── 身份、车主车辆
          ├─ fleet ───────── 附近车辆、资源账本
          ├─ order ───────── 报价时读 user 与 fleet
          ├─ dispatch ────── 选车读 fleet，抢单写 fleet 和 order
          └─ charging ────── 接收启动授权，生成计量事实

order    ── 支付成功 ────────────> dispatch
order    ── 分配确认 / 取消 ─────> dispatch、fleet
order    ── 启动充电授权 ────────> charging
charging ── 开始 / 暂停 / 恢复 ──> order
charging ── 最终计量 ────────────> order、fleet
fleet    ── 电量结清 / 释放 ─────> order
```

需要即时结果的校验、预占和分配采用 Spring HTTP Service Clients。跨域事实通过 RabbitMQ 和本地消息表传播。WebSocket 仅提醒界面更新，不能替代数据库、支付回执或消息队列。禁止在一个本地事务中串联抢单、预占和订单分配。

### 3.3 请求链路与框架分工

| 层次 | 默认技术 | 在本项目中的用法 |
|---|---|---|
| 浏览器 | Vue 3 组合式 API、TypeScript strict、Vue Router、Pinia、Vite | 单个前端按角色懒加载。Pinia 保存会话与进行中订单引用，退款和计量展示以服务端快照为准 |
| 交互与地图 | Element Plus、原生 Fetch / WebSocket、高德 JS API 适配器 | 后台表单、筛选与明细用组件库；移动页使用响应式布局。HTTP 封装统一处理幂等键、一次刷新、超时和 traceId |
| 入口 | Nginx、Gateway Server WebFlux、Reactor Netty | 演示环境 Nginx 提供静态资源和 TLS，转发 /api 与 /ws。网关走非阻塞过滤器，不装 JDBC、MVC 或业务 Mapper |
| 身份 | Spring Security、OAuth2 Resource Server、JWT | user 用标准编码器验证口令、签发短期访问令牌和轮换刷新凭据。网关与五个服务各自验签，业务层再校验归属。无需独立授权服务器 |
| 业务 HTTP | Spring MVC、嵌入式 Tomcat、Jakarta Validation、Jackson | 五个业务服务采用同步事务模型，参数校验与统一异常映射放在入口。金额、ID、UTC 时间按 4.1 做序列化契约测试 |
| 服务间访问 | HTTP Service Clients、RestClient、Spring Cloud LoadBalancer、Nacos Discovery | `@HttpExchange` 声明契约。阻塞调用仅位于业务服务。按服务名选择实例，读写超时和重试见 8.4 |
| 存储 | MyBatis-Plus、HikariCP、MySQL InnoDB、Flyway | 单表 CRUD 使用 Mapper，资源锁、幂等决议和账本显式写 SQL。每库独立迁移历史、单独的运行账号和迁移账号 |
| 位置与限流 | Spring Data Redis、Lettuce、GEO、ZSet、Lua | 位置与序号原子检查，网关按调用主体限流。令牌撤销、限流和定位分别定义失效策略，见 7.6 |
| 领域消息 | Spring AMQP、RabbitMQ、Outbox / Inbox | 支付后触发调度、计量结束扇出到交易和运力。用确认机制、业务唯一约束和到期扫描覆盖丢失与重复 |
| 任务与推送 | Spring Scheduling、Spring WebSocket | 时间到期由数据库截止字段裁决，多个实例用领取租约协作。订阅失败取 HTTP 快照，不依赖客户端在线 |
| 契约 | springdoc-openapi、OpenAPI 3、JSON Schema | 各 MVC 服务导出文档并入库，联调按差异审查接口变更。事件样本和 schema 与生产者同版本，管理文档仅内网开放 |

**示例路径**　车主发起 `POST /api/v1/quotes`，网关校验访问令牌，order 通过服务契约读取 user 中本人车辆和 fleet 中合格候选。两次查询结束后再以本地事务保存报价，返回价格快照。支付成功后通过 outbox 发 `order.paid`。dispatch 创建任务并推送邀请。即使 WebSocket 已断开，司机仍能用邀请列表接单。

### 3.4 服务依赖与代码组织

| 工程 | 必需能力 | 禁止的依赖或操作 |
|---|---|---|
| gateway-service | WebFlux 网关、Security、响应式 Redis、Actuator | 不加载 MVC、MyBatis、数据库连接池，不在事件循环执行阻塞调用 |
| user-service | MVC、Security、MyBatis、令牌签发和撤销 | 不保管救援车电量，不消费调度业务消息 |
| fleet-service | MVC、MyBatis、Redis GEO、AMQP、位置推送 | 不根据缓存余额承诺接单，不改订单状态 |
| order-service | MVC、MyBatis、HTTP 客户端、AMQP、计费与补偿 | 不计算设备终值，不控制其他服务的数据库事务 |
| dispatch-service | MVC、MyBatis、HTTP 客户端、AMQP、邀请推送 | 不自行认定超时请求失败，不直接扣电 |
| charging-service | MVC、MyBatis、AMQP、可注入 Clock、进度推送 | 不结算资金，不通过前端上报时间计算费用 |

各业务工程都接入认证、迁移和健康检查。API 包只公开 DTO、错误码及调用契约。接口放在提供方契约包，超时、身份、指标和实例选择由调用方配置。`flash-common` 按需引用，禁止一个公共 starter 向所有工程拉入整套 Web、数据库和消息依赖。

### 3.5 部署拓扑与异常隔离

```text
浏览器 ── HTTPS/WSS ── Nginx :443 ── 静态文件 /flash-web
                          └─────── /api、/ws → gateway :8080
                                        └── 内网五个业务进程 :8101～8105
                                              ├─ 每个服务仅连自己的 MySQL 库
                                              ├─ Redis 位置、会话和限流
                                              └─ RabbitMQ 业务队列
运维入口 ── 私网 ── 健康检查、日志、消息管理、可选注册中心
```

- **开发**　Compose 启动 MySQL、Redis 和 RabbitMQ，IDE 运行本次需要的 Java 服务，Vite 代理到 gateway。完整联调增加 Nacos；离线单测显式关闭其注册和配置功能，用本地实例清单替代。容器之间使用 Compose DNS，不使用指向自身的 localhost。
- **联调**　网关与五个业务服务使用 Nacos Discovery 和 Config，按环境分 namespace，同一环境统一 group。显式设置 `spring.cloud.nacos.server-addr`，用 `spring.config.import=nacos:flashcharge.properties?group=FLASHCHARGE` 导入必需配置。网关 `lb://fleet` 与业务端 `http://fleet` 共用服务名，后者安装 LoadBalancer 拦截器。启用鉴权、注入专用凭据。必需配置缺失时启动失败，不自动切到静态地址。
- **演示**　前端生产构建交给 Nginx，路由保留 WebSocket Upgrade 头，连接超时大于心跳间隔。只公开 HTTPS 入口，MySQL、Redis、MQ、Nacos 及管理端点均在私网。单实例演示不承诺高可用。
- **故障隔离**　地图不可用可回退估算。位置失效不接受新匹配。MQ 不可用时已提交业务留在 outbox，恢复后按真实截止时间推进。订单、预占、计量和退款写入结果不明时先查业务键，禁止返回假成功。

### 3.6 工程质量与运维证据

| 环节 | 工具与实现 | 进入下一阶段的证据 |
|---|---|---|
| 编译与依赖 | Maven Wrapper、Enforcer、Boot 父 POM、Cloud 与 Alibaba BOM、npm 锁文件 | JDK 版本一致，依赖树无混用 Boot 3/4 和重复 starter，前端可执行 npm ci |
| 业务单测 | JUnit Jupiter、Mockito、固定 Clock | 不依赖网络验证边界电量、时间、幂等键、费率和状态转换 |
| 数据与消息集成 | Testcontainers 启动真实 MySQL、Redis 和 RabbitMQ | 实测唯一约束、条件更新、位置脚本、重投和 ACK，内存数据库不能代替这些用例 |
| 页面与契约 | vue-tsc、Vitest、Playwright、OpenAPI 差异检查 | 四角色权限、手机端布局、断线恢复和 T01 账单断言通过 |
| 持续集成 | GitHub Actions 或同等 CI 执行同一套仓库脚本 | 每次合并运行后端 verify、前端类型检查/测试/构建、迁移与契约检查；演示前跑端到端回归 |
| 可观测性 | SLF4J、Logback、Actuator、Micrometer Observation | HTTP 与 MQ 传递追踪上下文，使用 orderId 串联异步重试。Prometheus 仅在需要聚合指标时启用 |
| 压测 | JMeter 非 GUI 运行、只读对账脚本 | 报告含环境、样本、延迟分位、业务冲突与差异数，见 11.3 |

### 3.7 兼容性决策与官方依据

1. **Spring 主线**　按 [Spring Cloud 兼容表](https://spring.io/projects/spring-cloud)和 [Spring Cloud Alibaba 版本说明](https://sca.aliyun.com/docs/2025.x/overview/version-explain/)选择 Boot 4.0.x ＋ Cloud 2025.1.x ＋ Alibaba 2025.1.0.0。官方表列举的基准配对为 4.0.0 与 2025.1.0，本项目在同一分支采用 4.0.11 与 2025.1.6，补丁组合由 10.2 的本地测试核实。JDK 21 满足 [Boot 4.0 系统要求](https://docs.spring.io/spring-boot/4.0/system-requirements.html)。
2. **客户端**　[Spring Cloud OpenFeign](https://docs.spring.io/spring-cloud-openfeign/reference/) 已进入功能完备维护阶段，官方推荐 HTTP Service Clients。新接口只维护一份声明，参照 [LoadBalancer 集成说明](https://docs.spring.io/spring-cloud-commons/reference/spring-cloud-commons/loadbalancer.html)绑定服务名。
3. **维护期限**　[Spring Boot 官方支持周期](https://api.spring.io/projects/spring-boot/generations)列出的 4.0.x 社区支持截止日为 **2026-12-31**。本组合用于本地开发和求职演示。到期前重新核对 Alibaba 兼容矩阵，正式上线前迁至仍受维护且通过回归的组合，或确认已有适用的延长支持。禁止通过关闭兼容性校验、强行覆盖传递依赖来升级。
4. **数据与 Web**　[MyBatis-Plus 安装说明](https://baomidou.com/getting-started/install/)区分 Boot 4 starter。[springdoc 版本矩阵](https://springdoc.org/#what-is-the-compatibility-matrix-of-springdoc-openapi-with-spring-boot)按 Boot 小版本选型。前端依据 [Node.js 发布计划](https://nodejs.org/en/about/previous-releases)与 [Vite 支持范围](https://vite.dev/releases)选用 LTS 运行时和稳定构建工具。
5. **按需求引入**　首版先用 Gateway Redis 限流和数据库条件更新。仅在需要独立熔断规则时评估 Sentinel，只有压测显示重复竞争成本高才评估 Redisson。接入独立硬件再评估 MQTT。首版不部署 EMQX、Seata、Kafka、XXL-JOB、时序库或 Kubernetes。

## 04　统一业务规则与状态机

### 4.1 数据口径

| 项目 | 约定 |
|---|---|
| 主键 | BIGINT 正整数，服务端生成；HTTP、MQ、WebSocket 一律传十进制字符串，避免前端精度丢失 |
| 电量 | 数据库、消息和接口均为整数 Wh，1 kWh = 1000 Wh；功率用 W。首版损耗系数为 1，救援车使用独立供电电池，不扣行驶能耗 |
| 金额 | CNY 整数分，单价为分/kWh，使用长整型或 BigDecimal，最终按分 HALF_UP，禁止浮点金额 |
| 时间 | MySQL DATETIME(3) 存 UTC，接口 ISO 8601 UTC；页面按 Asia/Shanghai 显示。以服务端时间判定，恰好到期即失效 |
| 坐标 | 首发地图统一 GCJ-02；经度在前，纬度在后，保留 6 位小数。接入设备原始坐标需在边界转换并标记来源 |
| 并发版本 | 业务实体 version 单调递增。写请求使用来源状态和必要的版本条件，事件带所属聚合版本 |
| 差异处理 | 订单、收款、退款、资源释放与计量分别存状态，页面组合展示。金额与终值不可通过普通编辑修改 |

### 4.2 报价与结算

车主档案含可用容量 `capacityWh`，当次输入 `socPct` 为 0～100 的整数。首版可补上限 `floor(capacityWh × (100 − socPct) / 100)`。接口只接受 10000、20000、40000 Wh，超过上限拒绝并提示可选档位。车主电量仅用于演示估算，真实车辆应以设备授权计量为准。

```text
基础服务费      = 2000 分
每千瓦时单价    = 150 分
电费分(w)       = floor((w × 150 + 500) / 1000)
预付分          = 2000 + 电费分(目标Wh)
最终应收分      = 实际Wh为0时取0，否则为2000 + 电费分(实际Wh)
应退分          = 成功预付分 − 最终应收分
可分配Wh        = 剩余Wh − 安全保留Wh − 已预占Wh
```

费率和目标量在报价时快照，报价 120 秒内可生成一笔订单。创建后有 15 分钟支付期，报价到期不改变已建订单。默认费用在创建后不能重算。实际电量最多等于预占量。异常读数超限时冻结核验，不静默截断设备终值。全额使用时无需产生零元退款。

| 案例 | 预付 | 实际交付 | 电费 | 实付 | 退回 |
|---|---:|---:|---:|---:|---:|
| 20 度提前结束 | 50.00 | 12.600 kWh | 18.90 | 38.90 | 11.10 |
| 20 度全部交付 | 50.00 | 20.000 kWh | 30.00 | 50.00 | 0.00 |
| 20 度无交付 | 50.00 | 0 | 0 | 0 | 50.00 |
| 小数舍入边界 | 35.00 | 0.010 kWh | 0.02 | 20.02 | 14.98 |

### 4.3 订单状态归交易服务

| 当前状态 | 事件与前提 | 下一状态 | 同事务动作 |
|---|---|---|---|
| WAIT_PAY | 同用户支付成功且未过期 | MATCHING | 写唯一支付流水，确定派单截止，发 OrderPaid |
| WAIT_PAY | 到期或取消 | CANCELLED | 标记无需退款，移除车主车辆占用 |
| MATCHING | 有效尝试分配成功且未超期 | ASSIGNED | 存司机、服务商、救援车、预占 ID，发 AssignmentConfirmed |
| ASSIGNED | 本单司机出发 | EN_ROUTE | 写出发时间 |
| EN_ROUTE | 位置新鲜且签到距离 ≤ 200 米 | ARRIVED | 生成车主可查看的短时确认码 |
| ARRIVED | 本单司机提交有效确认码 | STARTING | 消耗确认码，固化唯一 startId，发 ChargeAuthorized |
| STARTING | 收到有效的开始事件 | CHARGING | 关联 sessionId |
| CHARGING / PAUSED | 暂停 / 恢复事件 | PAUSED / CHARGING | 使用会话版本拒绝回退 |
| STARTING / CHARGING / PAUSED | 最终计量到达且绑定匹配 | SETTLING | 存终值和应收、创建必要退款 |
| MATCHING 至 ARRIVED | 允许取消，含超时和确认故障 | CANCELLING | 阻止新分配，发 OrderCancelled，创建全额退款 |
| CANCELLING | 应退已退且占用已清 | CANCELLED | 关闭，解除车主车辆占用 |
| SETTLING | 计费成功、应退已退且电量已结清 | COMPLETED | 记结清时间，解除车主车辆占用 |
| 处理中状态 | 事实冲突或终值不可信 | REVIEW | 保留原阶段、原因、事实和未完成动作，冻结冲突操作 |
| REVIEW | 运营核实权威事实 | 原阶段或相应收尾状态 | 审计通过后重放缺失动作，不直接写终态 |

**终态判定**　取消到期和接单确认由 order 对同一行条件更新，只有一个转换能赢。用户取消命令若在接单后到达，按已接单取消政策处理；调度超时命令只能作用于 MATCHING。STARTING 与取消争用同一来源状态 ARRIVED，不能两边成功。充电结束事件可以先于开始事件到达，此时校验 startId、订单、车辆和预占绑定，直接结算。迟到的开始事件不得回退任何终态。

### 4.4 资源、调度、计量分别演进

| 对象 | 正常路径 | 边界 |
|---|---|---|
| 司机及救援车 | OFFLINE → AVAILABLE → HELD → BUSY → AVAILABLE | 最后心跳过旧时返回 OFFLINE，故障返回 MAINTENANCE；失联不能释放进行中任务 |
| 资源预占 | HELD → CONFIRMED → SETTLED | 未充电可 RELEASED，取消先到可直接写 RELEASED 占位；终态禁止复活 |
| 调度任务 | WAITING → CLAIMING → ASSIGNED | 明确失败可回 WAITING，过期 EXPIRED，取消 CANCELLED；结果未知保留 CLAIMING 待核实 |
| 计量会话 | RUNNING ↔ PAUSED → FINISHED | RUNNING 可直接 FINISHED；异常转 REVIEW，保留最后可信读数 |
| 支付与退款 | 支付 PAID，退款 PENDING → SUCCEEDED | 失败时 RETRYABLE 或 REVIEW；原支付流水保留，净额由两类流水计算 |

## 05　调度、并发与资源管理

### 5.1 候选筛选和时间预算

1. 司机上线需通过审核，有效绑定同服务商的空闲车。服务站营业，救援点在站点服务半径内。绑定期间司机、救援车均只能出现一次。
2. 空闲每 15 秒、在途每 5 秒上报。携带登录绑定世代 `bindingVersion`、递增 seq、采集时间、经纬度。拒绝旧绑定、过时序号、未来超过 5 秒或采集已超过 60 秒的点。以有效采集时间判新鲜度，满 60 秒失效。
3. Redis GEO 按救援点附近取车。过滤过期、站点关闭、越界、司机离线、被占用、设备故障、接口不匹配、电量不足。粗筛后按真实业务条件复核，邀请前和预占时再次检查。只记录拒绝码和必要指标。
4. 首版按直线距离升序、可分配电量降序、车辆 ID 升序保证结果稳定。每轮最多 5 人，仅本轮受邀且绑定未变的司机可接。优先未邀请的合格车，仍有名额可重新邀请，上一轮凭证作废。
5. 支付时记 `matchDeadline = paidAt + 90s`。相对支付时间 [0,30)、[30,60)、[60,90) 秒对应 3、5、10 km。消息迟到直接进入实际轮次，不延长截止。90 秒仍未分配时由 order 条件取消并全退。
6. 估算到达时间默认 `ceil(距离米 / 400) + 3` 分钟，标示“直线距离估算”，不参与计费。外部地图路线可用时显示路线预计值，断网回到估算。GPS 离线后提示最后更新时间，不继续移动图标。

**实例**　20 kWh 订单附近有 A、B、C 三辆车。A 距离 800 米，可用 15 kWh；B 距离 1.2 km，可用 30 kWh；C 距离 1.5 km，可用 80 kWh。A 记 ENERGY_LOW，B、C 都可收到邀请。邀请次序与最终获胜者分开记录，先成功取得任务的合格司机获单。

### 5.2 抢单协调协议

```text
司机                  dispatch                  fleet                 order
 接受邀请 ──────────> 领取本轮任务
                      创建 attemptId
                      ├── 预占资源 ────────────> 写 HELD 和流水
                      ├── 申请确认分配 ──────────────────────────────> 条件写 ASSIGNED
                      └── 查确认结果 <─────────────────────────────── 返回权威绑定
                       收到分配事件 <──────────────────────────────── 本地消息转发
                                                确认 HELD <────────── 同一分配事件
```

1. dispatch 校验登录司机、当前轮次、邀请有效期、订单号和绑定版本，使用 `WHERE state='WAITING' AND round_no=? AND version=?` 领取任务，单事务记 CLAIMING 和唯一 attemptId。失去竞争返回最新归属或冲突。Redisson 不作为正确性前提。
2. fleet 在一个事务内锁定该单资源控制行，再按司机、救援车、电量账户顺序校验。写活动占用和电量流水。资源 ID 使用 attemptId，重试查原结果。任何条件失败回滚整笔。司机、车、单均有活动唯一约束。
3. order 用 attemptId 记录决议。锁订单后检查派单截止、当前状态、授权服务身份、不可变请求字段；同一事务写入绑定、状态日志、决议和发送记录。相同请求重试返回首次决议，不得创建第二个绑定。
4. 收到已确认结果，dispatch 把任务置 ASSIGNED，fleet 把 HELD 转 CONFIRMED。车主端以 order 为准。若确认事件未到，可按订单查询补齐。启动充电前必须核实该笔占用已确认。
5. 若确认请求超时，dispatch 保留处理中，先查 order 决议。明确拒绝可按 attemptId 释放；**查询未找到不能证明请求失败**。若决定放弃，调用 order 的 fence 接口，锁同一订单并写 REJECTED 决议。若已接受则返回 ACCEPTED，恢复原分配。迟到确认必须读取决议。只有拒绝已持久化才释放本次资源并允许新尝试。
6. 预占响应丢失也复用 attemptId，明确放弃时先 fence，再调用 fleet 按尝试释放。即使尚未预占也记录该 attemptId 的终态，阻止迟到预占。释放只作用于匹配的占用，不能误释放下一次尝试。

### 5.3 取消、结清与乱序

- 用户取消及调度到期写入不可逆的订单取消事实。fleet 在同一事务锁订单资源控制行、设置 closed、释放本单当前占用并写出 ResourcesClosed。取消先到也需保存 closed 记录；晚到的预占或确认不得复活车辆。没有绑定也必须回复关闭结果。
- 终值事件包含 orderId、startId、sessionId、attemptId、rescueVehicleId、actualWh。fleet 根据权威绑定核验，若本地仍为 HELD，应先查询 order 确认同一尝试，再一次性结清。不能因为确认事件迟到丢弃结算。
- 结清时 `remainingWh -= actualWh`，`reservedWh -= targetWh`，释放司机和车辆占用，写唯一结清流水和 ResourcesClosed 事件。剩余量与冻结量分开变化，不能先扣全额再重复扣实际量。
- order 可先收到资源回执。先持久化事实，等待计量、退款等其余条件齐备后再进入终态。重复、乱序均重新评估终态条件。资源回复与订单绑定不一致时告警并核验。
- HELD 超过 60 秒触发核实，绝不因计时器直接释放。已在救援途中或充电中，车辆离线 60 秒提示，超过 180 秒建异常单；不自动派出第二辆车。

### 5.4 资源 SQL 参考

```sql
UPDATE t_vehicle_energy
SET reserved_wh = reserved_wh + :targetWh, version = version + 1
WHERE rescue_vehicle_id = :vehicleId
  AND :targetWh > 0
  AND remaining_wh - safety_wh - reserved_wh >= :targetWh;

UPDATE t_vehicle_energy
SET reserved_wh = reserved_wh - :targetWh,
    remaining_wh = remaining_wh - :actualWh,
    version = version + 1
WHERE rescue_vehicle_id = :vehicleId
  AND reserved_wh >= :targetWh
  AND :actualWh BETWEEN 0 AND :targetWh;
```

以上仅为事务内电量操作，不能单独调用。先校验预占记录状态和数量，条件更新影响行数必须为 1，否则整笔回滚并查询原因。服务商补能只允许车空闲且未占用时以正增量入账，禁止超过额定容量或覆盖历史电量。

## 06　模拟充电与计费恢复

### 6.1 现场确认与授权

司机到达必须校验本单归属与最新位置。车主端获取 6 位一次性码，5 分钟有效，仅车主可见。存带服务端密钥的校验值，不记明文；车主主动重新生成会使旧码失效。司机单笔连续错误 5 次冻结校验 5 分钟，管理员可查失败次数。启动授权写入前复核有效占用，交易服务基于当前状态原子消费验证码。

每个订单只允许一个 startId 和一条会话。启动接口返回 202，页面在 STARTING 等待 ChargingStarted 或终值。授权事件迟到或会话创建后应答丢失时，按 startId 查询、重投。超过 60 秒无法确认则创建核验记录，不能在未知状态下退款并释放车辆。

### 6.2 可恢复的模拟计量

固定使用 `min(车辆额定功率, 60000 W)`；启动授权包含功率与目标量快照。模拟计量按服务端时间推进，刷新频率和在线人数不能改变读数。注入 Clock 便于测试。

```text
累计运行毫秒 = 已封存运行毫秒 + 当前运行段毫秒
当前运行段毫秒 = RUNNING 时 max(0, now − segmentStartedAt)，暂停时为 0
累计交付Wh = min(targetWh, floor(powerW × 累计运行毫秒 / 3_600_000))
目标运行毫秒 = ceil(targetWh × 3_600_000 / powerW)
```

- 累计时间先相加再取整，避免多次暂停损失电量。使用 64 位算术。60 kW 运行 756 秒交付 12600 Wh，20 kWh 在 1200 秒达标。
- RUNNING 持久化开始时间、目标结束时间和已封存毫秒。定时查询到期记录，读请求也可触发幂等收尾。模拟器约定服务停机期间时间继续推进，恢复时补算至目标上限；真实设备不能套用此假设。
- 司机可暂停和恢复，车主或本单司机可结束。暂停锁行封存运行时长，恢复另开运行段，暂停超过 10 分钟按最后可信量自动结束。时间回拨或读数倒退先保留最后可信读数并报警。
- 结束、达标和异常停机竞争同一会话行；获胜者冻结 finalWh、stopReason、endedAt 及终值事件。后续命令返回相同终值。自动达标按理论达标时刻封顶，即使扫描较迟也不延长计费时长。
- 持久化开始、暂停、恢复、结束及每 30 秒检查点。前端每 3 秒收到一次进度即可，无需将每次推送写入数据库。未知终值转 REVIEW，保留现场凭据和占用，核实后以审计命令产生唯一终值。

### 6.3 账单与退款

交易服务处理最终计量时锁订单、校验会话绑定和目标量，落费用明细，必要时创建一笔差额退款。模拟支付适配器支持成功、首次超时、重复回执与失败重试。对同一外部流水号先查后补，结果未知时禁止换号重复扣款或退款。支付成功、订单状态修改与事件写入共用本地事务。未支付过期由同一行的截止条件裁决。

对账视图至少显示订单号、预付、应收、已退、待退、目标 Wh、实际 Wh、车辆扣减 Wh、冻结余额、资源回执和最后错误。金额不平优先查退款流水，电量不平优先查会话终值和预占流水；没有可信读数时严禁人工直接填满目标量。

## 07　数据库与缓存设计

### 7.1 建表约定

下表给出 V1 最小逻辑模型。表均使用 InnoDB、utf8mb4。默认有 id BIGINT 主键、created_at、updated_at；可变聚合带 version BIGINT。U 表示唯一索引，I 表示普通索引，括号中的列按书写顺序建立联合索引。关联 ID 同主键类型，枚举 VARCHAR(32)，金额和 Wh 为 BIGINT，功率及计数 INT，经纬度 DECIMAL(10,6)，业务键 VARCHAR(64)，payload 与快照 JSON。除未发生的时间、未产生的绑定及明确可选信息外字段非空。数据库约束与业务校验共同生效。

交易流水、决议、计量终值不允许物理覆盖。修改业务事实采用冲正或新审计记录。关联快照按需要存，车辆、司机、价格等基础资料改变不得改写订单。跨库只存外部 ID，不建外键。启用严格模式，每库独立版本脚本并支持空库重建。

### 7.2 用户库 flash_user

| 表 | 核心字段 | 关键索引与约束 |
|---|---|---|
| t_user | display_name, phone_cipher, phone_index, password_hash, role, status, token_version | U(phone_index)，手机号加密存储，索引用独立密钥生成 |
| t_owner_vehicle | user_id, plate_cipher, plate_index, model, capacity_wh, connector, status | U(user_id,plate_index)，I(user_id,status) |
| t_address | user_id, label, lng, lat, detail_cipher, status | I(user_id,status) |
| t_user_preference | user_id, default_address_id, default_vehicle_id | U(user_id)，锁定用户行校验资源归属后改引用 |
| t_refresh_session | user_id, token_digest, expires_at, revoked_at, family_id | U(token_digest)，I(user_id,expires_at) |

### 7.3 运力库 flash_fleet

| 表 | 核心字段 | 关键索引与约束 |
|---|---|---|
| t_merchant / t_station | 前者 owner_user_id,name,status；后者 merchant_id,name,lng,lat,radius_m,status | U(owner_user_id)，I(merchant_id,status) |
| t_driver | user_id, merchant_id, station_id, audit_status, duty_state | U(user_id)，I(station_id,duty_state) |
| t_rescue_vehicle | merchant_id, station_id, asset_no, connector, power_w, device_state | U(asset_no)，I(station_id,device_state) |
| t_binding | driver_id, rescue_vehicle_id, binding_version, bound_at | U(driver_id)，U(rescue_vehicle_id)，只存当前绑定 |
| t_vehicle_energy | rescue_vehicle_id, capacity_wh, remaining_wh, safety_wh, reserved_wh | U(rescue_vehicle_id)，0 ≤ reserved_wh ≤ remaining_wh ≤ capacity_wh |
| t_resource_guard | order_id, closed, current_attempt_id, close_reason | U(order_id)，终态标记不能回退 |
| t_active_assignment | order_id, attempt_id, driver_id, rescue_vehicle_id | 四列各自唯一，仅存活动占用；结清或释放时删除 |
| t_reservation | attempt_id, order_id, rescue_vehicle_id, driver_id, target_wh, actual_wh, state | U(attempt_id)，I(order_id)，I(state,updated_at)，空释放允许资源字段为空 |
| t_energy_log | operation_id, kind, rescue_vehicle_id, order_id, delta_wh, delta_reserved_wh, balance_wh | U(operation_id,kind)，I(rescue_vehicle_id,created_at) |

释放占位以 attemptId 和 orderId 定位。所有预占、释放、确认和结清走相同资源锁顺序。司机改绑必须空闲，更新绑定版本并清理旧在线记录。安全余量可高于当前剩余量，此时可售量显示为零，禁止接单。

### 7.4 交易库 flash_order

| 表 | 核心字段 | 关键索引与约束 |
|---|---|---|
| t_tariff | revision, base_fen, unit_fen_per_kwh, effective_at, enabled | U(revision)，不可改历史价格 |
| t_quote | user_id, owner_vehicle_id, target_wh, snapshot, prepay_fen, expires_at | I(user_id,expires_at)，快照含位置、车辆、费率、需求 |
| t_order | order_no, user_id, owner_vehicle_id, quote_id, request_id, state, snapshot, pay_deadline, match_deadline, driver_id, merchant_id, rescue_vehicle_id, attempt_id, start_id, session_id, resource_closed, cancel_reason | U(order_no)，U(quote_id)，U(user_id,request_id)，I(state,pay_deadline)，I(state,match_deadline)，I(user_id,id)，I(driver_id,state) |
| t_active_rescue | owner_vehicle_id, order_id | U(owner_vehicle_id)，U(order_id)，终态清理 |
| t_assignment_decision | order_id, attempt_id, decision, request_hash, reason | U(attempt_id)，I(order_id)，确认与拒绝互斥 |
| t_arrival_code | order_id, verifier, expires_at, consumed_at, failures, locked_until | U(order_id)，仅通过重发生成新明文 |
| t_order_log | order_id, previous_state, next_state, actor_id, reason, order_version | U(order_id,order_version) |
| t_payment / t_refund | order_id, trade_no, amount_fen, state, retry_at, receipt | 各表 U(order_id)，U(trade_no)，I(state,retry_at)，一单一笔支付、至多一笔退款 |
| t_bill | order_id, session_id, actual_wh, base_fen, energy_fen, payable_fen, refund_fen, tariff_snapshot | U(order_id)，U(session_id)，取消无会话可空 |
| t_case | order_id, category, status, owner_id, evidence, action_log | I(status,updated_at)，I(order_id,category) |

### 7.5 调度库与充电库

| 库 / 表 | 核心字段 | 关键索引与约束 |
|---|---|---|
| dispatch / t_dispatch_task | order_id, state, round_no, attempt_id, match_deadline, next_at, policy_revision | U(order_id)，I(state,next_at)，取消先到可写终态 |
| dispatch / t_dispatch_round | task_id, round_no, radius_m, starts_at, expires_at, rejected_counts | U(task_id,round_no) |
| dispatch / t_invitation | task_id, round_no, driver_id, rescue_vehicle_id, binding_version, distance_m, rank_no, expires_at | U(task_id,round_no,driver_id)，I(driver_id,expires_at) |
| dispatch / t_claim_attempt | attempt_id, task_id, invitation_id, driver_id, state, reason, next_check_at | U(attempt_id)，I(state,next_check_at) |
| charging / t_charge_session | order_id, start_id, attempt_id, rescue_vehicle_id, driver_id, state, power_w, target_wh, elapsed_ms, segment_started_at, next_due_at, final_wh, ended_at, stop_reason | U(order_id)，U(start_id)，I(state,next_due_at) |
| charging / t_meter_record | session_id, seq, measured_wh, measured_at, kind | U(session_id,seq)，读数单调，final_wh 仅从锁定会话写入 |
| charging / t_charge_log | session_id, actor_id, action, reason, session_version | U(session_id,session_version) |

### 7.6 通用可靠性表与 Redis

| 表 | 最小字段与索引 |
|---|---|
| t_outbox | event_id 唯一，event_type, aggregate_id, aggregate_version, payload, status, next_retry_at, retry_count, lease_until；I(status,next_retry_at) |
| t_inbox | consumer_name, event_id, processed_at；U(consumer_name,event_id)，幂等记录和业务操作同事务 |
| t_request | actor_id, operation, request_id, body_hash, result_ref, state, lease_until；U(actor_id,operation,request_id) |
| t_audit | actor_id, action, target_type, target_id, reason, trace_id, before_summary, after_summary；I(target_type,target_id,created_at) |

每个服务按需建本地表。消息去重保留时间覆盖可重放窗口，首版至少 30 天。支付、退款、分配、计量另有长期业务唯一键。通用请求记录保留 24 小时，过期后仍由业务键防重。

| Redis Key，统一前缀 fc:{env}: | 结构与时效 | 失效后处理 |
|---|---|---|
| geo:vehicles:{city} | GEO，按车 ID | 心跳重建，过期成员清理 |
| last:vehicles:{city} | ZSet，score 为最新采集毫秒 | 60 秒过期过滤，清理前核对旧时间 |
| pos:{vehicleId} | Hash，经纬度、绑定版本、seq、采集时间，TTL 60 秒 | 无位置拒绝新派单 |
| session:revoked:{jti} | String，至令牌过期 | 访问令牌短期有效，冻结使用账号版本再校验 |
| limit:{route}:{actorId} | 固定窗口计数，TTL 随窗口 | 限流异常时登录及验证码接口保守拒绝 |

Redis 单机开发版里，位置写入与过期清理通过 Lua 比较绑定世代、序号与时间，避免清理删掉新点。Redis 不保存唯一账本。定位不可用时暂停新匹配并明确提示，已接单仍保留，按照时限恢复或走异常流程。

## 08　接口契约与前端协作

### 8.1 通用规范

外部统一前缀 `/api/v1`，内部为 `/internal/v1`，以下路径省略前缀。公开接口仅注册、登录、刷新。业务请求携带 Bearer 令牌，身份、角色和租户来自经校验的上下文。所有业务写命令携带 `Idempotency-Key`（8～64 位），位置心跳使用绑定世代和 seq。相同调用方、操作及键必须对应相同路径参数和规范化请求体，改变内容返回 409。先查已完成结果，再校验易变的报价、库存与资源。处理中返回 202 和查询入口。

响应体统一 `code, message, data, traceId`。成功 code 为 OK，异步受理为 ACCEPTED。创建 201、查询 200、异步 202。列表使用 cursor 和 limit，默认 20，最大 100，返回 items、nextCursor。金额分、时间 UTC、能量 Wh，ID 传字符串。每次服务端变更返回资源 ID、state 和 version。正式实现后以仓库内 OpenAPI 快照做契约回归。

### 8.2 外部 REST 清单

| 方法与路径 | 调用者 | 请求重点 → 响应 |
|---|---|---|
| POST /auth/register、/auth/login | 匿名 | phone,password → 车主 ID 或 accessToken,refreshToken,expiresIn |
| POST /auth/refresh、/auth/logout | 有效刷新凭据 / 本人 | refreshToken → 轮换令牌 / 撤销会话 |
| GET /me | 登录用户 | → userId,role,displayName,permissions |
| GET、POST /me/vehicles | 车主 | plate,model,capacityWh,connector → ownerVehicleId |
| PATCH、DELETE /me/vehicles/{id} | 本人 | 可改字段及 version → 更新或停用 |
| GET、POST /me/addresses；PATCH、DELETE /me/addresses/{id} | 本人 | label,lng,lat,detail → 地址档案 |
| PATCH /me/preferences | 本人 | defaultVehicleId,defaultAddressId → 默认引用 |
| GET、POST /merchant/stations；PATCH /merchant/stations/{id} | 服务商 | name,lng,lat,radiusM,status → 站点 |
| GET、POST /merchant/drivers；PATCH /merchant/drivers/{id} | 服务商 | 邀请账号、stationId、审核状态 → driverId |
| GET、POST /merchant/vehicles；PATCH /merchant/vehicles/{id} | 服务商 | assetNo,stationId,connector,powerW,capacityWh,safetyWh,deviceState → 车辆 |
| POST /merchant/vehicles/{id}/replenishments | 服务商 | deltaWh,reason → 剩余电量与流水 |
| PUT、DELETE /driver/binding | 司机 | rescueVehicleId → bindingVersion，解绑前必须下线 |
| POST /driver/duty | 司机 | online,bindingVersion → 上下线结果 |
| POST /driver/positions | 司机 | bindingVersion,seq,capturedAt,lng,lat → 是否接受与过期时间 |
| POST /quotes | 车主 | ownerVehicleId,socPct,targetWh,location,safeParking → 报价、可用数量、预计到达 |
| POST /orders | 车主 | quoteId → orderId,payDeadline,prepayFen |
| POST /orders/{id}/payments | 本单车主 | 渠道固定 SIMULATED，服务端取金额 → tradeNo,matchDeadline |
| GET /orders、/orders/{id}、/orders/{id}/timeline、/orders/{id}/bill | 按归属 | 列表、详情、状态日志、账单；司机不能查看收退款明细 |
| POST /orders/{id}/cancel | 本单车主 | reason → 取消或退款进度 |
| GET /driver/invitations | 上线司机 | → invitationId,roundNo,distanceM,targetWh,expiresAt，不返回精确住址 |
| POST /invitations/{id}/claims | 受邀司机 | → attemptId,orderId,state；202 时查 GET /claims/{attemptId} |
| POST /orders/{id}/depart、/arrive、/fault | 本单司机 | 服务端验证位置，故障需 reason → 新状态 |
| POST /orders/{id}/arrival-code | 本单车主 | → 一次性确认码、有效期，重新申请使原码失效 |
| POST /orders/{id}/start | 本单司机 | arrivalCode → startId,STARTING |
| GET /orders/{id}/tracking | 车主、本单司机 | → 位置、更新时间、ETA、sessionId、读数及版本 |
| POST /sessions/{id}/pause、/resume、/stop | 司机；车主仅 stop | reason → 会话状态及累计读数 |
| GET /sessions/{id} | 本单参与人 | → state,powerW,deliveredWh,measuredAt,version |
| GET /ops/orders/{id}/dispatch、/reconciliation | 平台 | → 调度记录 / 三项对账差异 |
| GET /ops/cases；POST /ops/cases/{id}/actions | 平台 | action,reason,evidence,version → 审计 ID 和核验结果 |

故障发生在充电开始前时按取消政策处理；已产生计量则请求停止并按可信量结算。列表和单资源接口都要校验归属。GET 路径中的 {id} 由前端替换，组合路径里的动作沿用该行完整资源前缀。

### 8.3 一笔可以手算的请求

```http
POST /api/v1/quotes
Content-Type: application/json
Authorization: Bearer <access-token>
Idempotency-Key: quote-demo-001

{
  "ownerVehicleId": "101",
  "socPct": 20,
  "targetWh": 20000,
  "location": {"lng": 113.931000, "lat": 22.534000, "detail": "P2区 B12"},
  "safeParking": true
}
```

```json
{
  "code": "OK", "message": "报价有效", "traceId": "demo-01",
  "data": {
    "quoteId": "201", "targetWh": 20000, "baseFen": 2000,
    "unitFenPerKwh": 150, "prepayFen": 5000, "eligibleCount": 2,
    "etaMinutes": 6, "etaSource": "DISTANCE_ESTIMATE",
    "expiresAt": "2026-12-01T02:02:00Z"
  }
}
```

示例时钟为 02:00:00Z。随后提交 `{"quoteId":"201"}`，收到订单 301。用新的支付键调 `POST /orders/301/payments`，请求体为空对象。任一请求超时均使用对应原键重试。示例位置只用于演示，不关联实际人员。

### 8.4 内部调用

| 服务 / 路径 | 调用方 | 关键约定 |
|---|---|---|
| user GET /owners/{userId}/vehicles/{id} | order | 校验归属、可用容量、接口、脱敏车型 |
| fleet POST /candidates/search | order、dispatch | 经纬度、半径、接口、目标 Wh → 可用车与过滤摘要，车主仅得聚合结果 |
| fleet POST /reservations | dispatch | attemptId,orderId,driverId,rescueVehicleId,bindingVersion,targetWh,deadline,connector,location → HELD 或明确拒绝 |
| fleet GET /reservations/{attemptId} | dispatch、order | 核验实际预占、车辆及绑定状态 |
| fleet POST /reservations/{attemptId}/release | dispatch | orderId,decisionId → 核验拒绝决议后按次释放或空释放 |
| order POST /orders/{id}/assignment、/assignment-fence | dispatch | attemptId 和资源快照或拒绝原因 → decisionId,ACCEPTED / REJECTED |
| order GET /orders/{id}/decision?attemptId=… | dispatch、fleet | 订单状态、绑定和尝试决议，UNKNOWN 不等于拒绝 |
| order POST /orders/{id}/match-timeout | dispatch | deadline → 仅过期 MATCHING 可取消 |
| charging GET /sessions/by-start/{startId} | order | 核验启动及终值，查不到时不得视为未开始 |
| fleet GET /drivers/{id}/position | order | 当前车、绑定、坐标和采集时间，供签到与在途展示 |

读超时建议 1 秒，写超时 2 秒，连接 500 毫秒作为联调起点。读请求在总预算内最多重试一次。写请求禁止客户端盲重试，使用业务键、结果查询与补偿。内部接口仅私网服务凭据可用，不暴露到网关。

### 8.5 统一错误语义

| HTTP | code | 前端动作 |
|---|---|---|
| 400 / 422 | INVALID_ARGUMENT、TARGET_TOO_HIGH、UNSAFE_LOCATION | 显示字段错误或救助提示 |
| 401 / 403 | LOGIN_REQUIRED、FORBIDDEN | 刷新一次或拒绝；他人私有订单可统一返回 404 |
| 409 | IDEMPOTENCY_CONFLICT、STATE_CHANGED、ACTIVE_ORDER | 重新获取权威状态，避免重复创建 |
| 409 | INVITE_EXPIRED、ALREADY_CLAIMED、ENERGY_LOW、VEHICLE_BUSY | 移除失效邀请并提示原因 |
| 409 / 410 | NO_CAPACITY、QUOTE_EXPIRED、PAY_EXPIRED | 刷新运力或重新报价 |
| 422 / 429 | ARRIVAL_TOO_FAR、CODE_INVALID、TOO_FREQUENT | 提示重新定位或等待 Retry-After |
| 503 | POSITION_UNAVAILABLE、UPSTREAM_UNAVAILABLE | 提示暂不可用，已发写请求先查结果 |

## 09　事件、推送与可靠性

### 9.1 RabbitMQ 契约

交换机 `fc.events.v1`，类型 topic、持久化。不同业务消费者使用不同持久队列 `fc.{service}.{event}.v1`，同服务多实例竞争消费。路由键固定，业务消息持久化。每个队列有独立错误队列；延迟唤醒使用固定 TTL 队列加死信路由，按 30 秒、15 分钟等时长分队列。事件内的绝对截止时间才是判断依据。

| 路由键 / 生产者 | 消费者 | data 最少字段及执行动作 |
|---|---|---|
| order.paid / order | dispatch | orderId,location,connector,targetWh,paidAt,matchDeadline → 建唯一任务 |
| order.assigned / order | fleet、dispatch | orderId,attemptId,driverId,rescueVehicleId → 确认占用与任务 |
| order.cancelled / order | fleet、dispatch | orderId,reason,attemptId 可空 → 封闭资源及任务，表示取消决定已生效 |
| charge.authorized / order | charging | orderId,startId,attemptId,driverId,rescueVehicleId,targetWh,powerW → 唯一会话 |
| charge.started、charge.paused、charge.resumed / charging | order | orderId,startId,sessionId,sessionVersion,deliveredWh → 更新充电阶段 |
| charge.finished / charging | order、fleet | 绑定字段、actualWh、endedAt、stopReason → 结算和资源扣减 |
| fleet.closed / fleet | order | orderId,attemptId 可空,closeKind,debitedWh,reservedAfterWh → 核对资源回执 |
| order.pay-due / order | order | orderId,payDeadline → 检查未付过期 |
| dispatch.round-due / dispatch | dispatch | taskId,roundNo,expiresAt → 校验轮次、扩大范围或通知到期 |
| ops.review-required / 业务服务 | order | orderId,category,sourceRef,reason → 幂等生成运营异常单 |

```json
{
  "eventId": "evt-demo-508",
  "type": "charge.finished",
  "schemaVersion": 1,
  "aggregateId": "501",
  "aggregateVersion": 3,
  "occurredAt": "2026-12-01T02:22:36Z",
  "traceId": "demo-01",
  "data": {
    "orderId": "301", "attemptId": "401", "startId": "451",
    "sessionId": "501", "rescueVehicleId": "602",
    "actualWh": 12600, "stopReason": "CUSTOMER_STOP",
    "endedAt": "2026-12-01T02:22:36Z"
  }
}
```

### 9.2 投递、重试和人工恢复

1. 业务写入与 outbox 同事务。提交后立即尝试发送，扫描器每 5 秒按租约领取未发送记录。发送开启 mandatory、Publisher Confirm 与 Return 检查。只有确认成功且没有退回才标记已发送。启动时逐个检查必要队列及绑定，不能把单个路由成功等同于所有订阅均已配置。
2. 消费端先校验 schema，再按消费者和 eventId 去重，业务变更与 inbox 同事务。提交成功才 ACK。相同事件重新投递无副作用。不同 eventId 的相同终值还必须被业务键拦截，值不同转核验。
3. 临时故障退避 5、15、30、60、300 秒。消息重试使用持久重试队列或本地待处理表，确保新副本可恢复后才确认原消息。格式错误直接进错误队列。超过预算保留失败原因、原事件 ID 和告警，禁止无限立即重入。
4. 乱序消息按订单终态、资源关闭标记和聚合版本判定。尚缺前置数据的事件放入可重试待处理记录，不将“未处理”永久标为成功。不同聚合的 version 不比较大小。
5. 人工重放先查权威数据、已成功消费记录与唯一业务流水。核准后保留原 eventId 和内容，记录操作人、工单与重放原因。已成功消费但业务事实有误时执行受审计的修正命令，不删去重记录。

### 9.3 WebSocket 与断线恢复

网关提供 `/ws/v1/{fleet|dispatch|charging}` 路由。客户端按页面建立所需连接。登录后通过 `POST /api/v1/ws-tickets` 申请一次性票据，绑定目标服务、角色和资源范围，30 秒有效。握手后首帧认证，5 秒未认证断开。不得把长期令牌放入 URL。司机只能订阅自己，订单订阅按归属和服务阶段授权，订单终态撤销位置订阅。

| 消息 | 来源 | 包含信息 |
|---|---|---|
| INVITATION | dispatch | invitationId、粗略位置、目标量、剩余时间 |
| LOCATION | fleet | orderId、车辆位置、采集时间、bindingVersion、seq |
| PROGRESS | charging | sessionId、elapsedMs、deliveredWh、powerW、seq、state |

推送是提示，不能据此触发结算。进度 seq 使用会话内单调读数序号或快照时间，不能仅用不变化的状态版本。客户端按流去重，断开后 1、2、4、8 秒退避，先订阅并缓冲新消息、再取 HTTP 快照、合并较新消息。连续失败切到 5 秒轮询。单实例本地发送，多实例可用 Redis Pub/Sub 向连接所在节点转发；丢失时由快照恢复。

## 10　工程结构、环境与上线准备

### 10.1 目标工程布局

以下为规划布局，目录在对应里程碑建立。独立 Maven 聚合工程，groupId 为 `com.flashcharge`。所有路径相对项目根目录。

```text
flashcharge/
  README.md                 开发规范源
  开发手册.html              离线阅读版
  docs/                     生成工具、决策与测试记录
  pom.xml
  flash-common/             core、web、cloud、mq、redis、mybatis
  flash-api/                每个服务的外部 DTO、事件和 HTTP Service 契约
  gateway-service/
  user-service/
  fleet-service/
  order-service/
  dispatch-service/
  charging-service/
  flash-web/                一个前端，按角色与业务功能分区
  deploy/                   compose、配置样例、环境变量模板
  sql/                      五库迁移、演示种子、只读核验 SQL
  tests/                    联调、并发、故障演练
```

业务服务按功能分包，例如 `fleet.energy` 下设 controller、application、domain、infrastructure。Controller 只处理身份、参数和 DTO；应用层编排本地事务；领域层处理计量、状态及价格；基础设施实现 Mapper 与适配器。简单查询可直接分层。common 禁止引入领域实体或具体服务依赖。API 模块不传数据库实体。服务间只能依赖契约包。

### 10.2 环境计划

| 组件 | 首版选择 | 本地约定 |
|---|---|---|
| JDK / Maven | Java 21 LTS / 3.9.x | UTF-8、release 21，提交 Maven Wrapper |
| Spring | Boot 4.0.11、Cloud 2025.1.6、Alibaba 2025.1.0.0 | 业务进程用 spring-boot-starter-webmvc，网关用 spring-cloud-starter-gateway-server-webflux |
| 安全与接口 | Spring Security 7.0.10（BOM）、springdoc 3.0.3 | 采用 spring-boot-starter-security-oauth2-resource-server，MVC 服务发布 OpenAPI |
| 数据访问 | MyBatis-Plus 3.5.19、Flyway 11.14.1（BOM） | mybatis-plus-spring-boot4-starter、spring-boot-starter-flyway、flyway-mysql。分页插件按需添加同版 JSQLParser 模块 |
| MySQL | 8.4 LTS | 3306，按库区分运行和迁移权限，开发与测试库分开 |
| Redis | Redis Open Source 8.x | 6379，使用已维护的稳定修复版本，按环境隔离 |
| RabbitMQ | 4.4.x 管理版 | 5672，管理端 15672 仅本地；独立 vhost 和低权限账号，参见[发行维护表](https://www.rabbitmq.com/release-information) |
| 注册与配置 | Nacos Server / Client 3.1.1、Spring Cloud LoadBalancer | 内网主端口 8848，客户端 gRPC 9848；隔离测试改用 18848 和 19848。Nacos 控制台另映射到 18080，避免与网关冲突 |
| Web | Node 24 LTS、Vue 3.5、TypeScript、Vite 8.4 | Vue Router 5、Pinia 4、Element Plus 2；5173 本地代理，提交 package-lock.json |
| 地图 | 高德适配器与固定坐标适配器 | 默认无外部依赖，浏览器密钥按域名限制，服务密钥仅后端使用 |

上表明确 Java 主线版本及其他组件的选型范围。POM 和 Compose 提交时使用明确的正式版本，禁止写 x、latest、SNAPSHOT 或浮动版本区间。Spring Security、Jackson、Lettuce、Spring AMQP、JUnit 和 Testcontainers 优先跟随 Boot BOM。Spring Cloud 模块由 spring-cloud-dependencies 管理，Nacos Discovery 和 Config 两个 starter 由 spring-cloud-alibaba-dependencies 管理。M0 在 `docs/versions.md` 记录精确版本、镜像摘要、兼容性结果及核对日期。

配置按 local、test、demo 隔离。`.env.example` 仅列变量及说明，真实值由环境提供。至少包含 DB_HOST、各库账号、REDIS_URL、MQ_URL、NACOS_ADDR、NACOS_NAMESPACE、JWT_KEYS、INTERNAL_CREDENTIALS、MAP_MODE、PAYMENT_MODE、CHARGING_MODE。启动时校验运行模式，演示支付、测试时钟、故障注入仅 local/test/demo 开放，禁止暴露公网。费率、派单策略使用修订号并在业务创建时存快照。

**已验证的最小组合**　2026-12-19 使用本机 JDK 21.0.10、Maven 3.9.4，分别启动隔离的 WebFlux 网关和 MVC 测试进程。两个 profile 各跑离线与 Nacos 两个模式，共 4 项检查通过。Cloud 兼容性检查保持开启。工程构建时以当前受支持的 JDK 21 安全补丁复跑。可在项目根目录执行以下命令，两个 profile 分开运行。

```powershell
mvn -B -f tests/compatibility/pom.xml -Pgateway test
mvn -B -f tests/compatibility/pom.xml -Pmvc test
```

**真实 Nacos 联调**　在隔离的本机开发环境启动独立的 [Nacos 3.1.1](https://github.com/alibaba/nacos/releases/tag/3.1.1) 单机测试实例，主端口 18848，客户端 gRPC 端口 19848，控制台端口 18080。只允许本机访问。当前测试使用无业务凭据的本地 SDK 测试环境，不得指向共享或生产实例。以下命令仅启动测试客户端，实例需要单独启动和停止。

```powershell
mvn -B -f tests/compatibility/pom.xml -Pgateway "-Dflashcharge.nacos=true" test
mvn -B -f tests/compatibility/pom.xml -Pmvc "-Dflashcharge.nacos=true" test
```

开启该开关后，测试为本次运行生成独立的随机 group，发布带随机标记的配置并注册模拟 fleet 实例。应用从 Nacos 读取配置并注册自身。测试校验标记、健康实例端口与下游响应后删除配置，关闭临时客户端。离线模式显式禁用两个 Nacos starter 的连接行为，不要求注册中心在线。

| 检查 | 已覆盖 | 后续验收 |
|---|---|---|
| gateway | Netty 启动、静态及 Nacos 发现、lb://fleet 路由和真实回环 HTTP 请求 | 认证、限流、WSS、多个实例变更 |
| mvc | Tomcat、静态及 Nacos 发现、HTTP Service Clients 按名称调用、OpenAPI 文档、MyBatis-Plus 会话工厂和 H2 基本查询 | MySQL 条件更新、Flyway 迁移、真实账号权限和锁等待 |

本次使用独立的本机 Nacos Server 3.1.1，测试结束已停止。服务实例和模拟下游使用临时端口。Nacos 用例验证了随机配置值、被测服务注册的实际端口、发现的下游地址及 HTTP 响应。未验证集群切换、动态刷新或鉴权。H2 只在这项启动检查中使用。Redis、RabbitMQ 和五库集成仍须另行验证。FC-001 已将兼容性检查接入正式父 POM，前端构建与本地链路结果见 docs/versions.md。

### 10.3 M0 应实现的启动契约

**FC-001 本地启动**　在本目录使用 JDK 21 和 Node 24。首次构建需要联网下载依赖。Windows PowerShell 执行以下命令，macOS 或 Linux 首次运行需安装 unzip 及 sha256sum 或 shasum，并将 `.\mvnw.cmd` 换为 `sh ./mvnw`。

```powershell
.\mvnw.cmd -B clean verify
node deploy/local.mjs --all --check
node deploy/local.mjs
```

第二条命令启动全部六个进程，逐个检查 readiness，再通过网关访问用户服务，完成后自动停止。最后一条命令只保留网关和用户服务在前台运行，加 `--all` 可启动全部服务。按 Ctrl+C 停止。端口被占用时脚本会退出，请检查第 3.1 节的端口和已有进程。

另开终端，在本目录启动前端。

```powershell
npm --prefix flash-web ci
npm --prefix flash-web run build
npm --prefix flash-web run dev
```

打开 http://127.0.0.1:5173/ ，页面通过 Vite 代理请求 `GET /api/v1/health/user`。网关经本地静态服务发现转发至用户服务，预期 HTTP 200 且 JSON 的 `status` 为 `UP`，响应可包含探针分组信息。停止后端后可在页面重试，确认显示失败。当前检查只覆盖进程和路由，未接入持久化、消息、登录或真实注册中心。构建信息见 `docs/versions.md`。

**后续 M0 完整环境**　以下命令待 FC-002 等任务落实依赖编排和配置后执行。

```powershell
Set-Location -LiteralPath 'D:\code\alibaba\flashcharge'
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d
.\mvnw.cmd -B clean verify
.\mvnw.cmd -pl user-service -am package
```

先启动依赖并等待健康，再按库执行 Flyway 迁移、导入隔离演示数据，启动 user、fleet、order、dispatch、charging 和 gateway。前端用 `npm ci`、`npm run dev`。检查每个服务的内部 readiness、实例解析、消息绑定和网关登录。依赖未就绪时不得假报可写，存活检查不应因下游短暂失败触发全体重启。M0 补充完整启动脚本、停止命令、资源占用及种子说明。

### 10.4 安全、日志与可观测性

- 所有外部入口走网关。网关清除外来身份头，服务端验证签名、签发方、受众和过期时间。内部路由需独立服务身份与调用权限。禁止把角色或 merchantId 请求参数当作授权凭据。
- 密码使用成熟密码编码器，刷新令牌轮换且服务端只存摘要。每次请求结束清理线程上下文。用户注销、冻结后撤销会话。精确坐标、手机号、确认码和完整令牌不写日志或通用事件。
- 司机邀请前只展示范围与距离；精确救援点只对有必要的调度计算和本单已接单司机开放。调度消息限制队列访问并避免重复携带地址文字。司机位置只在履约期间供该车主查看。演示无历史轨迹长期存储。
- 创建报价时仅从 user 读取与登录人匹配的车辆。下单后保留快照，不暴露车主联系方式。所有单据的司机、车主与服务商权限均以持久化归属核验；尚未接单的司机只能读取自己的邀请。
- 结构化日志包含 traceId、orderId、attemptId、sessionId、eventId、状态变化和耗时。监测待发消息最老年龄、错误队列深度、超期 HELD、退款等待、位置过期率、结算差额及匹配耗时。指标标签不放订单 ID。
- 首版告警建议为错误队列有消息、待发超过 60 秒、退款等待超过 5 分钟、终态账不平。业务异常记录和告警独立于日志保留。管理员操作必须有原因和审计记录。

### 10.5 补偿作业与故障处置

| 作业 / 初始间隔 | 数据源 | 处理边界 |
|---|---|---|
| 待发重试 / 5 秒 | 各库 outbox | 租约过期重新领取，消息 ID 不变 |
| 到期扫描 / 5 秒 | order、dispatch 截止时间索引 | 遗漏延迟消息时补检查，终态跳过 |
| 位置清理 / 15 秒 | Redis ZSet | 二次比较采集时间，禁止按旧快照删新位置 |
| 分配恢复 / 15 秒 | CLAIMING、超期 HELD | 查决议，先确认或封闭再释放 |
| 计量到期 / 2 秒 | charging.next_due_at | 仅补算活跃会话，按实际到期时间封顶 |
| 订单核对 / 30 秒 | 未结算、未退款、资源未闭合 | 查最终事实并补发缺失步骤，无法确认则建工单 |
| 全量账本核验 / 每日 | 按日期分批读取各服务汇总 | 对比订单、交易、计量与电量，输出差异清单 |

扫描按索引分页，默认每批 100 条，使用租约和 version 抢占，多实例不得同时覆盖结果。发布采用向后兼容增量脚本，先加字段和消费者、再升级生产者。回退前暂停新写入，保留未消费消息、流水与快照，切回兼容版本，再重放并核对。禁止通过清库、删除队列或改终态“恢复”。

## 11　测试数据与验收设计

### 11.1 可重放样本

固定测试钟 `2026-12-01T02:00:00Z`，按用例独立重建测试数据。车主车辆 101，容量 60000 Wh，当前 20%，目标 20000 Wh。站点营业，服务半径 15 km，同一兼容接口，所有车辆额定输出 60000 W，安全余量 20000 Wh。下表坐标为测试夹具，距离用注入的固定值单测，GEO 集成测试按真实计算容差比对。

| 车 | 坐标（经度，纬度） | 剩余 / 可用 Wh | 预期 |
|---|---|---:|---|
| A 601 | 113.931000，22.541200 | 35000 / 15000 | 最近，电量不足 |
| B 602 | 113.931000，22.544800 | 50000 / 30000 | 邀请第一，演示获胜 |
| C 603 | 113.931000，22.547500 | 100000 / 80000 | 邀请第二，参与并发 |
| D 604 | 113.931000，22.570000 | 90000 / 70000 | 距离约 4 km，第二轮出现 |
| E 605 | 113.931000，22.538500 | 80000 / 60000 | 超过 60 秒无心跳，过滤 |

**标准演示**　报价后 10 秒下单、20 秒支付，B 和 C 同时接受邀请，通过测试屏障让 B 先获得任务。模拟移动到救援点，司机签到、车主取码，02:10:00Z 开始。02:22:36Z 车主主动结束。期望订单 COMPLETED，B 车从 50000 Wh 变成 37400 Wh，冻结 0、可用 17400 Wh。C 无占用。车主预付 5000 分，应收 3890 分，退款 1110 分。用同一终值消息再投两次，全部数值不变。

### 11.2 P0 必测清单

| ID | 操作或故障注入 | 断言 |
|---|---|---|
| T01 | 完整执行标准演示 | 三项对账无差异，按单号可回溯 |
| T02 | 同键并发下单 50 次；成功后等报价过期再重试 | 只有一个订单 ID；不同请求体同键冲突 |
| T03 | 同一辆车主车用两个有效报价并发建单 | 只有一条活动订单，其余返回 ACTIVE_ORDER |
| T04 | 支付与关闭并发，分别在截止前 1 毫秒和截止时触发 | 只有已付待调度或未付关闭，不得已付无单 |
| T05 | B、C 同时接一单；同司机同时接两单 | 每单、每司机、每车有效占用至多一条 |
| T06 | 无邀请、旧轮次、司机改绑后尝试接单 | 全部被拒，不产生预占 |
| T07 | 预占成功后丢响应，重试并插入迟到确认 | 同 attemptId 只冻结一次，fence 后旧确认不能生效 |
| T08 | order 已分配，dispatch 尚未更新时终止进程 | 扫描恢复为同一司机，不错误退款 |
| T09 | 取消事件先于支付事件、预占请求到达 | 任务和资源不复活，资金全退 |
| T10 | 三轮均未接单，故意丢失末轮定时消息 | 到期扫描自动关闭，全退且占用归零 |
| T11 | 新位置先到，旧位置和旧绑定随后到达 | 地图不回退，过期车不进入新候选 |
| T12 | 到达距离过远、重复确认码、启动与取消同时操作 | 不会出现已退款仍开始的新会话 |
| T13 | 运行 300 秒，暂停 60 秒，恢复再运行 456 秒 | 交付 12600 Wh，暂停 60 秒不计费 |
| T14 | RUNNING 期间重启，恢复时已超目标 | 最终只记 20000 Wh，收 5000 分，无退款 |
| T15 | 用户、司机、定时任务同时结束，终值早于开始事件 | 终值一份、扣电一次、订单不回退 |
| T16 | 相同会话收到两个不同 finalWh 或异常负读数 | 拦截冲突并建核验单，已结账不得重复变更 |
| T17 | 模拟退款已成功但本地丢回复 | 查同一流水后恢复，不二次退款 |
| T18 | Broker 停机后恢复，消费者提交后未 ACK 即退出 | outbox 最终送达，重复消费不产生额外流水 |
| T19 | 车主访问他人账单、服务商查看他站车辆、未授权订阅 | 拒绝访问且无个人信息泄露 |
| T20 | 推送连接中断后重连，补入旧进度 | HTTP 快照纠正显示，终态不倒退 |
| T21 | 正好剩安全电量、刚好可预占和少 1 Wh | 边界准确，安全余量不穿透 |
| T22 | 0 Wh、10 Wh、目标量、目标量加 1 Wh | 分别全退、收 2002 分、全收、转核验 |

### 11.3 性能与证据

先以 1、10、50 并发逐级验证附近检索、下单与抢单。独立测试“同一热点任务争用”和“不同订单正常成交”。固定机器规格、数据规模和定位刷新频率，预热 1 分钟、采集 5 分钟、重复 3 次。记录 P50/P95/P99、成功吞吐、业务拒绝数、系统错误率、锁等待及积压恢复时间。业务冲突与 5xx 分开算。

初步预算为本机 1 万个模拟位置、10 并发附近查询 P95 小于 300 毫秒，排除外部地图耗时。作为优化参考，实测后按环境校准。重复收费、重复分配和错误扣电为零容忍项。交付 `tests/reports/` 下的脚本版本、机器说明、失败样本、原始统计与对账报告，未运行的测试不记为通过。

## 12　实施计划与项目管理

### 12.1 单人迭代排期

下列为单人专注开发的估算，不含等待外部账号或真实硬件时间。按前后依赖排期，每阶段都包含页面、接口、测试和演示，不把联调集中到最后一天。

| 里程碑 | 工时 | 依赖 | 当期交付与过关条件 |
|---|---:|---|---|
| M0 工程可启动 | 3～4 人日 | 本手册 | 依赖锁定、五库隔离、网关到 user 的健康链路，空环境可复建 |
| M1 有车可查 | 5～7 人日 | M0 | 四角色身份、站点与绑定、定位和筛选，A/E 被拒，B/C 入围，T11、T19 基础权限 |
| M2 有单可付 | 4～6 人日 | M1 | 报价、订单、模拟支付、取消、可靠发消息，T02～T04 |
| M3 能安全接单 | 6～8 人日 | M2 | 多轮邀请、资源预占、确认与封闭、故障补偿，T05～T10、T21 |
| M4 能交付并结清 | 6～8 人日 | M3 | 到达确认、充电会话、计量恢复、退款和电量结清，T01、T12～T17、T22 |
| M5 能证明可靠 | 5～7 人日 | M4 | 实时跟踪、异常台、消息故障演练、压测与部署，T18～T20 及全部回归 |

合计 **29～40 人日**，另预留约 20% 风险缓冲。第一笔完整模拟交易在 M4 验收。进度不足时优先降级地图样式、实时推送和统计，保留权限、幂等、计量、对账与异常恢复。

### 12.2 首轮任务单

| 编号 | 任务 | 前置 | 验收证据 |
|---|---|---|---|
| FC-001 | 创建独立 Maven 聚合工程，锁定兼容版本，配置编码和测试插件 | 无 | 依赖树、空工程构建记录 |
| FC-002 | 创建本地依赖编排和配置模板 | 无 | 中间件健康截图或脚本输出，仓库无密钥 |
| FC-003 | 五库最小权限与版本迁移约定 | FC-002 | 各账号仅可访问本库，重复初始化不损坏数据 |
| FC-004 | 统一错误码、Trace、身份校验与时间接口 | FC-001 | 网关鉴权和越权单测 |
| FC-005 | 建 user 与 gateway 最小纵向流程 | FC-003、004 | 注册登录、读取本人档案、拒绝跨用户请求 |
| FC-006 | 预置四角色和五辆车、固定时钟、地图适配器 | FC-005 | 无外部地图也可重放样本 |
| FC-007 | 运力台、绑定、上线、位置和候选查询 | FC-006 | 按 T11 验证，提供候选过滤样本 |
| FC-008 | M0 复跑离线与 Nacos 两种测试，M1 用 fleet 双实例复验 | FC-001、002 | 核对命名空间隔离、鉴权、配置更新、负载分配、故障实例摘除和重连 |
| FC-009 | 配置前后端自动构建、基础契约校验和真实依赖集成测试 | FC-001、003 | 干净检出可构建，测试库与开发库隔离，保留报告和精确依赖清单 |

每次只推进一条可演示业务路径。一个任务完成至少提交实现、迁移或配置差异、自动化验证、异常分支说明及必要文档变更。每个里程碑记录已通过用例、未解缺陷、延期原因和下一步。

### 12.3 风险与变更控制

| 风险信号 | 项目处理 |
|---|---|
| 派单协议反复补丁，出现不确定的订单归属 | 暂停扩功能，先跑 T05～T10，逐一核实决议和资源控制行 |
| 地图密钥不可用或配额受限 | 切固定坐标与直线 ETA，保留完整演示 |
| 工期超支、页面铺开太多 | 四端只做关键任务，P1 移出首发，保留异常入口 |
| 计量、退款或电量任一不平 | 阻止发布，保存样本和事件序列，先复现后修复 |
| 新增中间件或第六个业务服务 | 先记录现有瓶颈、替代方案、维护成本、退出条件和验证指标 |

### 12.4 发布与求职演示

- **发布门槛**　全量 P0 用例通过，未解决的重复计费、越权、资源泄漏均为零。新环境能复建，备份及兼容回退演练通过。配置和日志扫查无密钥与真实个人信息。
- **五分钟演示**　第一分钟定位并解释最近车辆未入选；第二分钟两司机同时接单；第三分钟出发、签到、确认；第四分钟通过测试钟推进到 12.6 kWh 并停止；第五分钟展示退款、电量账和重放无副作用。
- **技术证据**　保留一张实际调用时序、一份真实压测报告、一条从失败到恢复的订单时间线和一份架构决策记录。简历只写已经实现并可以演示的能力，明确标注模拟设备和模拟支付。

### 12.5 版本记录

| 版本 | 范围 | 状态 |
|---|---|---|
| 1.0 | 五个业务域、单城市即时补电、模拟支付和计量、资源补偿、端到端验收 | 设计基线，待开发 |
| 1.1 | 增加分层技术架构、服务依赖、版本矩阵、部署、质量与兼容性验证 | 架构选型，待 M0 实测 |
| 1.2 | 固定 Java 核心版本，首版采用静态服务发现，新增可复跑的网关和 MVC 检查 | 两项本地兼容性检查通过，完整联调待实施 |
| 1.3 | 对齐 Alibaba 兼容分支，恢复 Nacos 注册和配置，保留隔离离线测试 | 网关与 MVC 两种模式共四项检查通过，完整业务联调待实施 |
| 1.4 | FC-001 独立 Maven 工程、六个服务入口、前端与本地启动脚本 | 可验证网关到用户服务的健康链路，五库和中间件待接入 |

后续规范变更写入 `docs/decisions/`，至少记录背景、采用方案、影响接口、数据迁移、回退方法与替换的验收用例。变更先更新规范源，再生成阅读版。
