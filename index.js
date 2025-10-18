const express = require('express');
const WorkflowExecutor = require('./WorkflowExecutor');

const app = express();
// Use Express's built-in JSON middleware to parse request bodies
app.use(express.json());

const PORT = process.env.PORT || 3000;

/**
 * A simple root endpoint to confirm the server is running.
 */
app.get('/', (req, res) => {
    res.send('Workflow Execution Engine is running. Send a POST request to /run to execute a workflow.');
});

/**
 * The main endpoint for executing a workflow.
 * Expects a JSON body representing the workflow graph.
 */
app.post('/run', async (req, res) => {
    const workflow = req.body;

    // Basic validation for the workflow structure
    if (!workflow || !workflow.nodes || !workflow.edges) {
        return res.status(400).json({ error: 'Invalid workflow structure. "nodes" and "edges" are required.' });
    }

    try {
        console.log('Received workflow. Starting execution...');
        const executor = new WorkflowExecutor(workflow);
        const results = await executor.execute();
        console.log('Workflow execution completed successfully.');
        res.status(200).json({ status: 'Completed', results });
    } catch (error) {
        // Errors from the executor are caught here. This typically means a node's code failed.
        console.error("Workflow execution failed:", error.message);
        res.status(500).json({ 
            status: 'Failed', 
            message: error.message 
        });
    }
});

app.listen(PORT, () => {
    console.log(`Server is listening on http://localhost:${PORT}`);
});
