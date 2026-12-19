'use strict';
window.RatioFlowStorage = (() => {
    const activeKey = 'ratioflow-demo-mode';
    const scenarioKey = 'ratioflow-demo-scenario';
    const prefix = 'ratioflow-demo:';
    const raw = window.localStorage;
    let demoMode = raw.getItem(activeKey) === 'true';
    const scopedKey = key => demoMode ? prefix + key : key;

    return {
        getItem(key) {
            return raw.getItem(scopedKey(key));
        },
        setItem(key, value) {
            raw.setItem(scopedKey(key), value);
        },
        removeItem(key) {
            raw.removeItem(scopedKey(key));
        },
        isDemo() {
            return demoMode;
        },
        getScenario() {
            return raw.getItem(scenarioKey) || 'standard';
        },
        setScenario(scenario) {
            raw.setItem(scenarioKey, scenario);
        },
        setDemoMode(active) {
            demoMode = Boolean(active);
            if (demoMode) raw.setItem(activeKey, 'true');
            else raw.removeItem(activeKey);
        },
        setDemoItem(key, value) {
            raw.setItem(prefix + key, value);
        },
        clearDemoData() {
            const keys = [];
            for (let i = 0; i < raw.length; i++) {
                const key = raw.key(i);
                if (key?.startsWith(prefix)) keys.push(key);
            }
            keys.forEach(key => raw.removeItem(key));
        }
    };
})();
