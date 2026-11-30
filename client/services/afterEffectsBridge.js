/** The only module that talks to CSInterface. */

export class BridgeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "BridgeError";
    this.code = code;
  }
}

const EVAL_ERROR = "EvalScript error.";

/** Options for commands that can take long on large selections. */
export const SLOW_COMMAND = Object.freeze({ timeoutMs: 120000 });

/** JSON is a valid ExtendScript literal once these two separators are escaped. */
export function toScriptLiteral(value) {
  return JSON.stringify(value).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function createBridge({ evalScript, extensionPath, timeoutMs = 15000 }) {
  let loading = null;

  function run(script, limit = timeoutMs) {
    return new Promise((resolve, reject) => {
      // A timeout does not cancel work already running in After Effects.
      const timer = setTimeout(() => {
        reject(new BridgeError("TIMEOUT",
          "After Effects did not respond. Close any open dialog, then try again."));
      }, limit);
      evalScript(script, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
    });
  }

  async function loadHost() {
    const path = toScriptLiteral(`${extensionPath}/host/main.jsx`);
    const result = await run(
      `(function(){try{$.evalFile(new File(${path}));return "OK";}` +
      `catch(e){return e.toString()+" (line "+e.line+")";}})()`,
    );
    if (result !== "OK") {
      throw new BridgeError("HOST_LOAD_FAILED", `Could not load the host script: ${result}`);
    }
  }

  function ensureLoaded() {
    if (!loading) {
      loading = loadHost().catch((error) => {
        loading = null; // allow a retry
        throw error;
      });
    }
    return loading;
  }

  return {
    async call(command, payload = {}, options = {}) {
      await ensureLoaded();
      const raw = await run(
        `$.global.MotionFlow.dispatch(${toScriptLiteral(command)},${toScriptLiteral(payload)})`,
        options.timeoutMs,
      );
      if (raw === EVAL_ERROR) {
        loading = null;
        throw new BridgeError("HOST_EVAL_ERROR", "After Effects could not run the command.");
      }
      let response;
      try {
        response = JSON.parse(raw);
      } catch {
        throw new BridgeError("BAD_RESPONSE", `Unreadable response from After Effects: ${raw}`);
      }
      if (!response || response.ok !== true) {
        throw new BridgeError(response?.error?.code ?? "UNKNOWN",
          response?.error?.message ?? "The command failed.");
      }
      return response.data;
    },
  };
}

/** Real bridge inside CEP; elsewhere every call fails clearly. No fake data. */
export function createCepBridge(scope) {
  if (!scope.__adobe_cep__ || !scope.CSInterface) {
    return {
      async call() {
        throw new BridgeError("NOT_IN_AFTER_EFFECTS",
          "Open this panel inside After Effects: Window > Extensions > MotionFlow.");
      },
    };
  }
  const cs = new scope.CSInterface();
  return createBridge({
    evalScript: (script, callback) => cs.evalScript(script, callback),
    extensionPath: cs.getSystemPath(scope.SystemPath.EXTENSION),
  });
}
