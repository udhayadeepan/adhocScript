(function() {
    'use strict';

    // --- CONFIGURATION & STATE ---
    const APP_ID = 'dynamic-xml-form-app';
    const TARGET_PATH = '/admin/adhocOperations';
    const XML_SOURCE_URL = "https://workdrive.zoho.in/file/7yt766af327b27a7f4b59938fa2df6ca93dc4"; // <-- Set your remote XML URL here if needed

    // **NEW**: Placeholders for variables required by your custom network functions.
    // These may need to be defined on the host page or configured here.

    let state = {
        regexes: {},
        paramGroups: {},
        actions: [],
    };

    // **NEW**: User-provided function to format parameters
    function checkAndFormCrossDCURL(params, opURL, methodName, subParam) {
        if (typeof subParam != "undefined" && subParam != '') {
            params = params + subParam;
        }
        if (methodName == 'POST') {
            params += "&" + csrfPair;
        }
        return [opURL, params];
    }

    // --- INITIALIZATION ---
    function init() {
        if (typeof jQuery === 'undefined') {
            console.error('jQuery is not loaded. This script requires jQuery for its network calls.');
            alert('ERROR: jQuery is not available. The Adhoc API UI cannot function.');
            return;
        }
        if (document.getElementById(APP_ID)) return;
        injectCSS();
        createUI();
        attachEventListeners();
        loadInitialXml();
    }

    // --- UI & STYLES ---

    function injectCSS() {
        const style = document.createElement('style');
        style.textContent = `
            #${APP_ID} {
                position: fixed; top: 20px; right: 20px; width: 450px; max-height: 90vh;
                background: #f9f9f9; border: 1px solid #ccc; border-radius: 8px;
                box-shadow: 0 5px 15px rgba(0,0,0,0.2); z-index: 99999;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                display: flex; flex-direction: column; color: #333; font-size: 14px;
                transition: transform 0.3s ease-out, width 0.3s, height 0.3s;
            }
            #${APP_ID} * { box-sizing: border-box; }
            #${APP_ID}-header {
                padding: 10px 15px; background: #efefef; border-bottom: 1px solid #ccc;
                cursor: move; border-radius: 8px 8px 0 0; display: flex;
                justify-content: space-between; align-items: center;
            }
            #${APP_ID}-header h3 { margin: 0; font-size: 16px; user-select: none; }
            #${APP_ID}-header-controls { display: flex; gap: 5px; }
            #${APP_ID}-header-controls button {
                background: #e0e0e0; border: none; border-radius: 50%; width: 24px; height: 24px;
                cursor: pointer; font-weight: bold; display: flex; align-items: center; justify-content: center;
                font-size: 16px; line-height: 1; padding-bottom: 2px;
            }
            #${APP_ID}-body { padding: 15px; overflow-y: auto; flex-grow: 1; }
            #${APP_ID}.minimized { height: auto; max-height: 50px; }
            #${APP_ID}.minimized #${APP_ID}-body { display: none; }
            #${APP_ID}-drop-zone { border: 2px dashed #ccc; border-radius: 5px; padding: 25px; text-align: center; color: #888; margin-bottom: 15px; }
            #${APP_ID}-drop-zone i { color: #6c757d; font-size: 12px; }
            #${APP_ID}-drop-zone.drag-over { border-color: #007bff; background: #e9f5ff; }
            #${APP_ID} label { display: block; margin-bottom: 5px; font-weight: bold; }
            #${APP_ID} label .required-star { color: #dc3545; }
            #${APP_ID} input, #${APP_ID} textarea {
                width: 100%; padding: 8px; border: 1px solid #ccc; border-radius: 4px; margin-bottom: 10px; font-family: inherit;
            }
            #${APP_ID} textarea { font-family: monospace; resize: vertical; }
            #${APP_ID} input.invalid, #${APP_ID} textarea.invalid { border-color: #dc3545; }
            #${APP_ID} .param-description { font-size: 12px; color: #666; margin-top: -8px; margin-bottom: 10px; }
            #${APP_ID} #submit-btn { width: 100%; padding: 10px; background: #007bff; color: white; border: none; border-radius: 4px; font-size: 16px; cursor: pointer; }
            #${APP_ID} #submit-btn:hover { background: #0056b3; }
            #${APP_ID} select { width: 100%; padding: 8px; border-radius: 4px; }
            #${APP_ID}-response-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px; }
            #${APP_ID}-response-header h4 { margin: 0; }
            #${APP_ID}-copy-btn { background: #6c757d; color: white; border: none; padding: 4px 8px; border-radius: 4px; font-size: 12px; cursor: pointer; }
            #${APP_ID}-copy-btn:hover { background: #5a6268; }
            #${APP_ID}-response { background: #282c34; color: #abb2bf; padding: 15px; border-radius: 5px; white-space: pre-wrap; word-break: break-all; margin-top: 0; max-height: 300px; overflow-y: auto; }
        `;
        document.head.appendChild(style);
    }

    function createUI() {
        const appContainer = document.createElement('div'); appContainer.id = APP_ID;
        appContainer.innerHTML = `
            <div id="${APP_ID}-header"><h3>Adhoc API Invoker</h3><div id="${APP_ID}-header-controls"><button id="${APP_ID}-min-btn" title="Minimize / Restore">－</button></div></div>
            <div id="${APP_ID}-body">
                <div id="${APP_ID}-drop-zone">Drop file or <input type="file" id="${APP_ID}-file-input" accept=".xml" style="display: none;"><label for="${APP_ID}-file-input" style="cursor: pointer; color: #007bff; text-decoration: underline;">select one</label>.<br><i id="${APP_ID}-drop-zone-status"></i></div>
                <div id="${APP_ID}-action-selector" style="display: none;"><label for="${APP_ID}-actions">Select an Action:</label><select id="${APP_ID}-actions"><option>-- Please select --</option></select></div>
                <div id="${APP_ID}-form-container"></div><div id="${APP_ID}-response-container"></div>
            </div>`;
        document.body.appendChild(appContainer);
    }

    // --- EVENT HANDLING ---
    function attachEventListeners() {
        const appContainer = document.getElementById(APP_ID);
        const dropZone = document.getElementById(`${APP_ID}-drop-zone`);
        const fileInput = document.getElementById(`${APP_ID}-file-input`);
        const actionSelect = document.getElementById(`${APP_ID}-actions`);
        const header = document.getElementById(`${APP_ID}-header`);
        const minBtn = document.getElementById(`${APP_ID}-min-btn`);
        fileInput.addEventListener('change', e => processFile(e.target.files[0]));
        dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
        dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('drag-over'); if (e.dataTransfer.files.length) processFile(e.dataTransfer.files[0]); });
        actionSelect.addEventListener('change', e => generateFormForAction(e.target.value));
        minBtn.addEventListener('click', () => appContainer.classList.toggle('minimized'));
        makeDraggable(appContainer, header);
    }

    function makeDraggable(element, handle) {
        let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
        handle.onmousedown = e => {
            if (e.target.tagName === 'BUTTON') return;
            e.preventDefault(); pos3 = e.clientX; pos4 = e.clientY;
            document.onmouseup = () => { document.onmouseup = null; document.onmousemove = null; };
            document.onmousemove = e => {
                e.preventDefault(); pos1 = pos3 - e.clientX; pos2 = pos4 - e.clientY; pos3 = e.clientX; pos4 = e.clientY;
                element.style.top = (element.offsetTop - pos2) + "px"; element.style.left = (element.offsetLeft - pos1) + "px";
            };
        };
    }

    // --- FILE & XML PROCESSING ---
    async function loadInitialXml() {
        const statusEl = document.getElementById(`${APP_ID}-drop-zone-status`);
        if (!XML_SOURCE_URL) { statusEl.textContent = 'Manual upload required.'; return; }
        try {
            statusEl.textContent = 'Attempting to load from source URL...';
            const response = await fetch(XML_SOURCE_URL);
            if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
            const xmlString = await response.text();
            parseXmlData(xmlString);
            statusEl.textContent = 'Loaded from source. Drop a file to override.';
        } catch (error) {
            console.error('Failed to load initial XML:', error);
            statusEl.textContent = 'Failed to load from URL. Please upload manually.';
        }
    }
    function processFile(file) {
        if (!file || !file.type.includes('xml')) { alert('Please select a valid XML file.'); return; }
        const reader = new FileReader();
        reader.onload = e => { parseXmlData(e.target.result); document.getElementById(`${APP_ID}-drop-zone-status`).textContent = `Loaded from file: ${file.name}`; };
        reader.onerror = () => alert('Error reading file.');
        reader.readAsText(file);
    }
    function parseXmlData(xmlString) {
        try {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlString, "application/xml");
            state = { regexes: {}, paramGroups: {}, actions: [] };
            const parseParamNode = (paramNode) => ({
                name: paramNode.getAttribute('name'), regex: paramNode.getAttribute('regex'), type: paramNode.getAttribute('type') || 'String',
                description: paramNode.getAttribute('description') || '', minLength: paramNode.hasAttribute('min-len') ? parseInt(paramNode.getAttribute('min-len'), 10) : null,
                maxLength: paramNode.hasAttribute('max-len') ? parseInt(paramNode.getAttribute('max-len'), 10) : null, minOccurrences: paramNode.hasAttribute('min-occurrences') ? parseInt(paramNode.getAttribute('min-occurrences'), 10) : 0,
            });
            xmlDoc.querySelectorAll('regexes > regex').forEach(r => { state.regexes[r.getAttribute('name')] = new RegExp(r.getAttribute('value')); });
            xmlDoc.querySelectorAll('param-groups > param-group').forEach(pg => { state.paramGroups[pg.getAttribute('name')] = Array.from(pg.querySelectorAll('param')).map(parseParamNode); });
            const adhocUrlsBlocks = xmlDoc.querySelectorAll(`urls[path="${TARGET_PATH}"]`);
            if (adhocUrlsBlocks.length === 0) throw new Error(`Could not find any <urls> with path="${TARGET_PATH}"`);
            adhocUrlsBlocks.forEach(adhocUrlsNode => {
                const endpointInfo = { path: adhocUrlsNode.getAttribute('path'), method: adhocUrlsNode.getAttribute('method'), actionParam: adhocUrlsNode.getAttribute('operation-param') };
                adhocUrlsNode.querySelectorAll('url').forEach(urlNode => {
                    const action = { value: urlNode.getAttribute('operation-value'), type: urlNode.getAttribute('operation-type'), description: urlNode.getAttribute('description'), params: [], endpoint: endpointInfo };
                    action.params.push(...Array.from(urlNode.querySelectorAll(':scope > param')).map(parseParamNode));
                    urlNode.querySelectorAll(':scope > param-group').forEach(pgRef => { if (state.paramGroups[pgRef.getAttribute('name')]) action.params.push(...state.paramGroups[pgRef.getAttribute('name')]); });
                    state.actions.push(action);
                });
            });
            populateActionsList();
        } catch (error) { alert(`Error parsing XML: ${error.message}`); console.error(error); }
    }

    // --- DYNAMIC FORM LOGIC ---
    function populateActionsList() {
        const actionSelect = document.getElementById(`${APP_ID}-actions`);
        state.actions.sort((a, b) => a.value.localeCompare(b.value));
        actionSelect.innerHTML = '<option value="">-- Please select --</option>';
        state.actions.forEach(action => {
            const option = document.createElement('option');
            option.value = action.value;
            option.textContent = `${action.value} (${action.endpoint.method.toUpperCase()})`;
            actionSelect.appendChild(option);
        });
        document.getElementById(`${APP_ID}-action-selector`).style.display = 'block';
    }
    function generateFormForAction(actionValue) {
        const formContainer = document.getElementById(`${APP_ID}-form-container`);
        formContainer.innerHTML = ''; document.getElementById(`${APP_ID}-response-container`).innerHTML = '';
        if (!actionValue) return;
        const action = state.actions.find(a => a.value === actionValue); if (!action) return;
        const form = document.createElement('form'); form.id = `${APP_ID}-dynamic-form`; form.onsubmit = handleFormSubmit;
        let formHTML = `<h4>${action.description || action.value}</h4>`;
        action.params.forEach(param => {
            const isRequired = param.minOccurrences > 0;
            const attrs = { id: `param-${param.name}`, name: param.name, title: `Regex: ${state.regexes[param.regex] ? state.regexes[param.regex].source : '.*'}`, 'data-regex-name': param.regex, required: isRequired, minlength: param.minLength, maxlength: param.maxLength };
            const attrsString = Object.entries(attrs).filter(([, val]) => val !== null && val !== false).map(([key, val]) => `${key}="${val}"`).join(' ');
            let inputElementHTML = (param.type.toLowerCase() === 'jsonobject') ? `<textarea ${attrsString} rows="5"></textarea>` : `<input type="text" ${attrsString}>`;
            formHTML += `<div><label for="param-${param.name}">${param.name}${isRequired ? '<span class="required-star">*</span>' : ''}</label>${inputElementHTML}${param.description ? `<p class="param-description">${param.description}</p>` : ''}</div>`;
        });
        formHTML += `<button id="submit-btn" type="submit">Execute (${action.endpoint.method.toUpperCase()})</button>`;
        form.innerHTML = formHTML; formContainer.appendChild(form);
    }

    //
    // --- ⬇️ MODIFIED FUNCTION: Uses jQuery.ajax ⬇️ ---
    //
    function handleFormSubmit(e) {
        e.preventDefault();
        const form = e.target;
        const selectedAction = state.actions.find(a => a.value === document.getElementById(`${APP_ID}-actions`).value);
        if (!selectedAction) { alert('Could not find selected action!'); return; }
        let validationErrorDetails = '';
        form.querySelectorAll('input, textarea').forEach(input => {
            const param = selectedAction.params.find(p => p.name === input.name); if (!param) return;
            let errors = []; const value = input.value;
            if (param.minOccurrences > 0 && value.trim() === '') errors.push('is required');
            if (param.minLength != null && value.length > 0 && value.length < param.minLength) errors.push(`must be at least ${param.minLength} chars`);
            if (param.maxLength != null && value.length > param.maxLength) errors.push(`must be no more than ${param.maxLength} chars`);
            const regex = state.regexes[param.regex];
            if (regex && value.length > 0 && !regex.test(value)) errors.push(`must match pattern /${regex.source}/`);
            if (errors.length > 0) { input.classList.add('invalid'); validationErrorDetails += `\n- ${param.name}: ${errors.join(', ')}`; }
            else { input.classList.remove('invalid'); }
        });
        if (validationErrorDetails) if (!confirm(`Validation failed:${validationErrorDetails}\n\nProceed anyway?`)) return;

        const formData = new FormData(form);
        formData.append(selectedAction.endpoint.actionParam, selectedAction.value);
        const paramsString = new URLSearchParams(formData).toString();
        const requestMethod = selectedAction.endpoint.method.toUpperCase();

        const responseContainer = document.getElementById(`${APP_ID}-response-container`);
        responseContainer.innerHTML = `<div id="${APP_ID}-response-header"><h4>Response</h4></div>`;
        const responsePre = document.createElement('pre'); responsePre.id = `${APP_ID}-response`;
        responseContainer.appendChild(responsePre);

        // Use the custom function to format the URL and params
        const urlObj = checkAndFormCrossDCURL(paramsString, selectedAction.endpoint.path, requestMethod, '');
        const finalUrl = urlObj[0];
        const finalData = urlObj[1];

        jQuery.ajax({
            type: requestMethod,
            url: finalUrl,
            data: finalData,
            headers: { 'dcname': dcname, 'crossDC': isCrossDCcall },
            beforeSend: function() {
                responsePre.textContent = 'Executing...';
            },
            success: function(responseText) {
                try { responsePre.textContent = JSON.stringify(JSON.parse(responseText), null, 2); }
                catch (err) { responsePre.textContent = responseText; }
                const responseHeader = document.getElementById(`${APP_ID}-response-header`);
                const copyBtn = document.createElement('button');
                copyBtn.id = `${APP_ID}-copy-btn`; copyBtn.textContent = 'Copy';
                responseHeader.appendChild(copyBtn);
                copyBtn.addEventListener('click', () => {
                    navigator.clipboard.writeText(responsePre.textContent).then(() => {
                        copyBtn.textContent = 'Copied!'; setTimeout(() => { copyBtn.textContent = 'Copy'; }, 2000);
                    }).catch(err => { console.error('Failed to copy: ', err); copyBtn.textContent = 'Error'; setTimeout(() => { copyBtn.textContent = 'Copy'; }, 2000); });
                });
            },
            error: function(xhr, status, error) {
                const errorText = xhr.responseText || 'An unknown error occurred.';
                responsePre.textContent = `Error: ${xhr.status} ${error}\n\n${errorText}`;
            }
        });
    }

    // --- START THE APP ---
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

})();