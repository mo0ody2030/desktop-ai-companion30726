import json
import sys
from pathlib import Path

# Ensure the actions package is importable when running from the project root.
action_dir = Path(__file__).resolve().parent
sys.path.insert(0, str(action_dir))

try:
    from desktop import desktop_control
except Exception as err:
    error_payload = {
        "success": False,
        "error": f"Could not import desktop control module: {err}",
    }
    print(json.dumps(error_payload))
    sys.exit(1)


def main():
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw or "{}")
        parameters = payload.get("parameters", payload)

        # Capture stdout from the underlying desktop control logic to avoid mixing it with JSON output.
        from io import StringIO

        original_stdout = sys.stdout
        sys.stdout = StringIO()
        try:
            result = desktop_control(parameters=parameters)
            debug_output = sys.stdout.getvalue().strip()
        finally:
            sys.stdout = original_stdout

        output_payload = {
            "success": True,
            "output": result,
        }
        if debug_output:
            output_payload["debug"] = debug_output

        print(json.dumps(output_payload))
    except Exception as err:
        error_payload = {
            "success": False,
            "error": str(err),
        }
        print(json.dumps(error_payload))
        sys.exit(1)


if __name__ == "__main__":
    main()
