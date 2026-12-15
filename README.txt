Google Meet 风格视频会议应用

运行环境：
- XAMPP（PHP 8.0 或以上）
- 支持 WebRTC 的现代浏览器
- 摄像头和麦克风权限

安装步骤：
1. 将 GoogleMeet 文件夹复制到 C:\\xampp\\htdocs\\GoogleMeet\\
2. 确认 data/rooms 文件夹允许 Apache/PHP 写入。
3. 在 XAMPP 中启动 Apache。
4. 浏览器打开：http://localhost/GoogleMeet/
5. 测试两人会议时，在两个独立浏览器会话中打开同一个会议链接。

注意事项：
- 摄像头和麦克风通常只能在 localhost 或 HTTPS 安全环境中使用。
- WebRTC 使用 Google 公共 STUN 服务。部分网络环境需要 TURN 中继服务器；依照原始需求，本项目没有加入 TURN 或第三方会议服务。
- 会议房间资料使用 JSON 文件保存，信令使用 PHP HTTP Polling。
- 当前采用 P2P Mesh 架构，参与人数增加时，每个浏览器的网络负载也会增加，适合小型会议测试。
- 浏览器对语音识别、设备选择、屏幕分享和 MediaRecorder 的支持程度不同。
- 本版本已加强 WebRTC 发起方判定、ICE Candidate 暂存、断线参与者清理及远端视频 Tile 更新；仍需在实际设备和不同网络环境进行双浏览器测试。
