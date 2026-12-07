/**
 * PlayableBridge —— 各广告平台的 CTA 跳转桥接
 *
 * 纯工具模块，不挂节点。游戏代码只需要调用 openStore()，
 * 由这里根据运行环境自动选择正确的平台 API。
 *
 * 重要：绝对不能自己 window.location 跳转，平台会拦截或判违规。
 */

type AnyWindow = Window & Record<string, any>;

function host(): AnyWindow {
    return window as AnyWindow;
}

/** 当前是否运行在广告容器里（有任一平台 SDK） */
export function hasAdBridge(): boolean {
    const g = host();
    return !!(g.FbPlayableAd || g.ExitApi || g.mraid
        || typeof g.install === 'function'
        || typeof g.openAppStore === 'function');
}

/**
 * 打开应用商店 / 执行 CTA。
 * 调用顺序按平台优先级：Meta → Google → Mintegral → TikTok/Pangle → MRAID
 */
export function openStore(): void {
    const g = host();

    // 1. Meta (Facebook)
    if (g.FbPlayableAd && typeof g.FbPlayableAd.onCTAClick === 'function') {
        g.FbPlayableAd.onCTAClick();
        return;
    }

    // 2. Google Ads (App Campaigns)
    if (g.ExitApi && typeof g.ExitApi.exit === 'function') {
        g.ExitApi.exit();
        return;
    }

    // 3. Mintegral / Playturbo
    if (typeof g.install === 'function') {
        g.install();
        return;
    }

    // 4. TikTok / Pangle
    if (typeof g.openAppStore === 'function') {
        g.openAppStore();
        return;
    }

    // 5. MRAID：AppLovin / Unity LevelPlay / Liftoff / Moloco
    const mraid = g.mraid;
    if (mraid && typeof mraid.open === 'function') {
        const state = typeof mraid.getState === 'function' ? mraid.getState() : 'ready';
        if (state === 'loading') {
            // MRAID 未就绪时不能直接 open，必须等 ready
            mraid.addEventListener('ready', () => mraid.open());
        } else {
            mraid.open();
        }
        return;
    }

    // 本地浏览器预览兜底：不跳转，只打日志
    console.log('[PlayableBridge] CTA 点击（未检测到广告 SDK，本地预览模式）');
}
