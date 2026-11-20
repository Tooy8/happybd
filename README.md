# 把今天，送给你 · 生日小世界

一个可以牵着 pixel 小人四处走、拆礼物的小网页。所有素材（角色、家具、图片）都会被打包进**一个 index.html**，双击就能打开，不需要服务器，也不需要联网。

## 直接玩

双击 `index.html` 即可。建议用 Chrome / Edge / Safari 最新版，横屏效果最好，手机上也能用摇杆玩。

- 摇杆 / `WASD` / 方向键：移动
- 空格 / 右边圆形按钮：互动（说话、牵手、拆礼物、进出门）
- 顶部房间名：直接切换场景
- 右上角 ♫：开关背景音乐（网页内合成的八音盒，不占文件体积）

## 换成她自己的照片

打开网页后，欢迎页点 **「把她的照片变成像素小人 ✧」**，选一张正脸照片。照片会被自动像素化成头像，出现在对话框里，并保存在浏览器本地（不会上传到任何地方）。

> 想要更"像她"的行走小人：发我一张她的照片，我可以按她的发型、衣服重新画一套像素小人，替换掉 `assets/girl-*.png`。

## 改台词 / 礼物（不用写代码）

编辑根目录的 `config.json`：

| 字段 | 作用 |
| --- | --- |
| `playerName` / `npcName` | 对话框里的称呼 |
| `intro` | 开场第一句话 |
| `letter` | 集齐礼物后出现的那封信 |
| `dialogues.start` | 走到"我"面前第一次说话时的一串台词 |
| `dialogues.idle` | 之后每次说话随机轮换的台词 |
| `dialogues.bed` / `bedNoHold` / `star` | 睡觉、没牵手时、许愿的台词 |
| `gifts[].scene` | 礼物放在哪个房间：`living` / `bedroom` / `garden` |
| `gifts[].x` / `y` | 礼物盒在场景里的位置（游戏画面是 640×360，`y` 是盒子底部） |
| `gifts[].name` / `message` | 拆开礼物时的标题和文字 |
| `gifts[].image` | 礼物图片路径，例如 `"images/gift1.png"`；留 `null` 就显示礼盒占位图 |

改完运行一次：

```bash
python3 tools/build.py
```

会重新生成 `index.html`（约 600 KB），把礼物图片也一起打包进去。之后把 `index.html` 发给对方即可，单独一个文件就够。

## 目录结构

```
index.html           ← 最终产物，双击可玩（发给对方的就是它）
config.json          ← 台词、礼物、名字（改这里）
src/index.html       ← 页面骨架（构建模板）
src/style.css        ← 样式
src/game.js          ← 游戏逻辑（移动/对话/场景/睡觉动画）
assets/              ← 从参考大图里切出来的像素素材
tools/build.py       ← 打包：把素材、图片、样式、脚本全部塞进一个 html
tools/prepare_assets.py ← 重新从 reference.png 切素材（需要 Pillow）
tools/devserver.py   ← 本地预览用，可忽略
```

本地预览（可选）：

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000
```

## 小提示

- 进度和照片存在浏览器本地（localStorage），换浏览器/清缓存会重置。
- 用 `file://` 直接打开也能玩；如果某个浏览器限制本地存储，只是进度不会保存，游戏本身不受影响。
- 背景音乐是进入后点按钮才响（浏览器要求先有交互）。
