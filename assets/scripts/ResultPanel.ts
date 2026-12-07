/**
 * ResultPanel —— 结算面板（再来一局 / 下载）
 *
 * 挂载方式：
 *   1. 把本组件挂在 Canvas-UI/Panel 上
 *   2. 把 Again 节点的 Button 拖到 againButton
 *   3. 把 Download 节点的 Button 拖到 downloadButton
 *
 * 显隐由 MoveHandler 控制：
 *   - 场景启动时 MoveHandler.onLoad() 会隐藏 Panel
 *   - 全部归位时 MoveHandler.tryWin() 会激活 Panel
 *   所以 Panel 在编辑器里初始 active 是 true 还是 false 都可以。
 */
import { _decorator, Component, Button, director, Scene } from 'cc';
import { openStore } from './PlayableBridge';

const { ccclass, property } = _decorator;

@ccclass('ResultPanel')
export class ResultPanel extends Component {

    @property({ type: Button, displayName: '再来一局按钮（Again）' })
    againButton: Button = null;

    @property({ type: Button, displayName: '下载按钮（Download）' })
    downloadButton: Button = null;

    onEnable() {
        if (this.againButton) {
            this.againButton.node.on(Button.EventType.CLICK, this.onAgain, this);
        }
        if (this.downloadButton) {
            this.downloadButton.node.on(Button.EventType.CLICK, this.onDownload, this);
        }
    }

    onDisable() {
        if (this.againButton?.node?.isValid) {
            this.againButton.node.off(Button.EventType.CLICK, this.onAgain, this);
        }
        if (this.downloadButton?.node?.isValid) {
            this.downloadButton.node.off(Button.EventType.CLICK, this.onDownload, this);
        }
    }

    /** 外部也可以手动调用（例如提前展示面板） */
    show(): void {
        this.node.active = true;
    }

    private onAgain(): void {
        this.node.active = false;
        // 单场景 Playable：直接重载当前场景，所有状态（坑位/托盘/选中）全部重置
        const scene: Scene = director.getScene();
        if (scene) {
            director.loadScene(scene.name);
        }
    }

    private onDownload(): void {
        openStore();
    }
}
