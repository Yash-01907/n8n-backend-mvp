const { parentPort } = require('worker_threads');
const vm = require('vm');

/**
 * This code runs in a separate thread.
 * It listens for a message from the main thread, which contains the code to execute.
 */
parentPort.on('message', (task) => {
    const { code, input } = task;

    // Wrap the user's code in an async IIFE to handle both sync and async code
    const scriptCode = `(async () => { ${code} })();`;

    // The 'fetch' function is globally available in modern Node.js,
    // so we can pass it directly into the context without requiring a separate module.
    const context = {
        input,
        console,
        fetch,
    };
    vm.createContext(context);

    try {
        const script = new vm.Script(scriptCode);
        // We give workers a much longer timeout since they are for heavy tasks.
        const result = script.runInContext(context, { timeout: 30000 }); // 30-second timeout

        Promise.resolve(result)
            .then(finalResult => {
                parentPort.postMessage({ status: 'success', result: finalResult });
            })
            .catch(error => {
                parentPort.postMessage({ status: 'error', error: error.message });
            });

    } catch (error) {
        parentPort.postMessage({ status: 'error', error: error.message });
    }
});

