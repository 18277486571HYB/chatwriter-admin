# ChatWriter Admin（独立运营控制台项目）

独立部署的平台运营后台（桌面端 + 移动端自适应），直连 `chatwriter-backend` (`:9210`)。

## 启动与构建

```powershell
$env:PATH = "C:\Users\lenovo\AppData\Local\nvm\v22.23.1;" + $env:PATH
npm install
npm run dev    # 默认端口 5176
npm run build  # 生产构建
```
