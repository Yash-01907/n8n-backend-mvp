const vm = require('vm');
const { Worker } = require('worker_threads');
const path = require('path');

/**
 * Handles the logic for parsing and executing a workflow graph
 * by delegating each node's execution to a separate Worker Thread.
 */
class WorkflowExecutor {
    /**
     * @param {object} workflow - The workflow definition.
     * @param {object} workflow.nodes - A map of node objects, with the key being the node ID.
     * @param {Array<object>} workflow.edges - An array of edge objects, e.g., { from: 'nodeA', to: 'nodeB' }.
     */
    constructor(workflow) {
        this.nodes = workflow.nodes;
        this.edges = workflow.edges;
        this.dependencies = {};
        this.dependents = {};
        this._buildGraph();
    }

    _buildGraph() {
        for (const nodeId in this.nodes) {
            this.dependencies[nodeId] = [];
            this.dependents[nodeId] = [];
        }
        for (const edge of this.edges) {
            if (this.dependencies[edge.to] && this.dependents[edge.from]) {
                this.dependencies[edge.to].push(edge.from);
                this.dependents[edge.from].push(edge.to);
            }
        }
    }

    async execute() {
        const finalResults = {};
        const nodePromises = {};
        for (const nodeId in this.nodes) {
            nodePromises[nodeId] = this._executeNode(nodeId, finalResults, nodePromises);
        }
        await Promise.all(Object.values(nodePromises));
        return finalResults;
    }

    /**
     * Executes a single node in a dedicated worker thread.
     * @private
     */
    async _executeNode(nodeId, finalResults, nodePromises) {
        const parentIds = this.dependencies[nodeId];
        const parentResultsArray = await Promise.all(
            parentIds.map(id => nodePromises[id])
        );

        const input = {};
        parentIds.forEach((id, index) => {
            input[id] = parentResultsArray[index];
        });
        
        const node = this.nodes[nodeId];

        // We now wrap the worker execution in a Promise to fit our async/await structure.
        return new Promise((resolve, reject) => {
            console.log(`Starting worker for node: ${nodeId}`);
            
            // Create a new worker, pointing to our runner script.
            const worker = new Worker(path.resolve(__dirname, 'code-runner.js'));

            // Listen for messages from the worker.
            worker.on('message', (message) => {
                if (message.status === 'success') {
                    finalResults[nodeId] = message.result;
                    resolve(message.result);
                } else {
                    const errorMessage = `Execution failed at node '${nodeId}': ${message.error}`;
                    finalResults[nodeId] = { error: errorMessage };
                    reject(new Error(errorMessage));
                }
                // Once we have a result, we can terminate the worker.
                worker.terminate();
            });

            // Handle errors from the worker itself.
            worker.on('error', (error) => {
                const errorMessage = `Worker for node '${nodeId}' encountered an error: ${error.message}`;
                finalResults[nodeId] = { error: errorMessage };
                reject(new Error(errorMessage));
                worker.terminate();
            });

            // Handle unexpected worker exits.
            worker.on('exit', (code) => {
                if (code !== 0) {
                    const errorMessage = `Worker for node '${nodeId}' stopped with exit code ${code}`;
                    // We only reject if no result has been sent yet.
                    if (finalResults[nodeId] === undefined) {
                         reject(new Error(errorMessage));
                    }
                }
            });

            // Send the code and its input to the worker to start execution.
            worker.postMessage({ code: node.code, input });
        });
    }
}

module.exports = WorkflowExecutor;

