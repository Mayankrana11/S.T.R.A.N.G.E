import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const HELPER_CS = path.join(__dirname, "mic-helper.cs");
const HELPER_EXE = path.join(__dirname, "mic-helper.exe");
const CSC_PATH = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe";

const HELPER_SOURCE = `using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

class MicHelper {
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumerator {}

    [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")]
    class PolicyConfigClient {}

    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator {
        int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    }

    [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection {
        int GetCount(out int count);
        int Item(int index, out IMMDevice device);
    }

    [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice {
        int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
        int OpenPropertyStore(int access, out IPropertyStore props);
        int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        int GetState(out int state);
    }

    [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore {
        int GetCount(out int count);
        int GetAt(int index, out PropertyKey key);
        int GetValue(ref PropertyKey key, out PropVariant value);
    }

    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume {
        int RegisterControlChangeNotify(IntPtr notify);
        int UnregisterControlChangeNotify(IntPtr notify);
        int GetChannelCount(out uint count);
        int SetMasterVolumeLevel(float db, Guid ctx);
        int SetMasterVolumeLevelScalar(float level, Guid ctx);
        int GetMasterVolumeLevel(out float db);
        int GetMasterVolumeLevelScalar(out float level);
        int SetChannelVolumeLevel(uint ch, float db, Guid ctx);
        int SetChannelVolumeLevelScalar(uint ch, float level, Guid ctx);
        int GetChannelVolumeLevel(uint ch, out float db);
        int GetChannelVolumeLevelScalar(uint ch, out float level);
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, Guid ctx);
        int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    [Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig {
        int GetMixFormat(string id, IntPtr fmt);
        int GetDeviceFormat(string id, int def, IntPtr fmt);
        int ResetDeviceFormat(string id);
        int SetDeviceFormat(string id, IntPtr epFmt, IntPtr mixFmt);
        int GetProcessingPeriod(string id, int def, IntPtr defPeriod, IntPtr minPeriod);
        int SetProcessingPeriod(string id, IntPtr period);
        int GetShareMode(string id, IntPtr mode);
        int SetShareMode(string id, IntPtr mode);
        int GetPropertyValue(string id, int store, IntPtr key, IntPtr val);
        int SetPropertyValue(string id, int store, IntPtr key, IntPtr val);
        int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
        int SetEndpointVisibility(string id, int visible);
    }

    [StructLayout(LayoutKind.Sequential)]
    struct PropertyKey {
        public Guid fmtid;
        public int pid;
    }

    [StructLayout(LayoutKind.Explicit)]
    struct PropVariant {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public IntPtr ptr;
    }

    static string Escape(string s) {
        if (s == null) return "";
        return s.Replace("\\\\", "\\\\\\\\").Replace("\\"", "\\\\\\"").Replace("\\r", "").Replace("\\n", "");
    }

    static string GetFriendlyName(IMMDevice dev) {
        try {
            IPropertyStore store;
            dev.OpenPropertyStore(0, out store);
            var key = new PropertyKey { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
            PropVariant pv;
            store.GetValue(ref key, out pv);
            return pv.ptr != IntPtr.Zero ? (Marshal.PtrToStringUni(pv.ptr) ?? "Microphone") : "Microphone";
        } catch {
            return "Microphone";
        }
    }

    static void GetVolumeInfo(IMMDevice dev, out bool muted, out int volumePct) {
        muted = false;
        volumePct = 100;
        try {
            var iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
            object obj;
            if (dev.Activate(ref iid, 23, IntPtr.Zero, out obj) == 0 && obj != null) {
                var vol = (IAudioEndpointVolume)obj;
                vol.GetMute(out muted);
                float scalar;
                vol.GetMasterVolumeLevelScalar(out scalar);
                volumePct = (int)Math.Round(scalar * 100);
            }
        } catch {}
    }

    static void UnmuteAndEnsureAudible(IMMDevice dev) {
        try {
            var iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
            object obj;
            if (dev.Activate(ref iid, 23, IntPtr.Zero, out obj) == 0 && obj != null) {
                var vol = (IAudioEndpointVolume)obj;
                vol.SetMute(false, Guid.Empty);
                float scalar;
                vol.GetMasterVolumeLevelScalar(out scalar);
                if (scalar < 0.25f) {
                    vol.SetMasterVolumeLevelScalar(0.85f, Guid.Empty);
                }
            }
        } catch {}
    }

    static int Main(string[] args) {
        Console.OutputEncoding = Encoding.UTF8;
        string cmd = args.Length > 0 ? args[0].ToLowerInvariant() : "list";
        var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumerator());

        string defId = "";
        try {
            IMMDevice defDev;
            if (enumerator.GetDefaultAudioEndpoint(1, 0, out defDev) == 0 && defDev != null) {
                defDev.GetId(out defId);
            }
        } catch {}

        IMMDeviceCollection col;
        enumerator.EnumAudioEndpoints(1, 1, out col); // eCapture, DEVICE_STATE_ACTIVE
        int count = 0;
        col.GetCount(out count);

        var items = new List<Tuple<IMMDevice, string, string, bool, int>>();
        for (int i = 0; i < count; i++) {
            IMMDevice dev;
            col.Item(i, out dev);
            string id;
            dev.GetId(out id);
            string name = GetFriendlyName(dev);
            bool muted;
            int vol;
            GetVolumeInfo(dev, out muted, out vol);
            items.Add(Tuple.Create(dev, id, name, muted, vol));
        }

        if (cmd == "set" && args.Length >= 2) {
            string target = args[1].Trim();
            string targetLower = target.ToLowerInvariant();
            Tuple<IMMDevice, string, string, bool, int> chosen = null;

            foreach (var it in items) {
                if (string.Equals(it.Item2, target, StringComparison.OrdinalIgnoreCase)) {
                    chosen = it;
                    break;
                }
            }
            if (chosen == null) {
                foreach (var it in items) {
                    string n = it.Item3.ToLowerInvariant();
                    if (n == targetLower || n.Contains(targetLower) || targetLower.Contains(n)) {
                        chosen = it;
                        break;
                    }
                }
            }
            if (chosen == null) {
                Console.WriteLine("{\\"ok\\":false,\\"error\\":\\"Matching microphone not found\\"}");
                return 1;
            }

            var policy = (IPolicyConfig)(new PolicyConfigClient());
            policy.SetDefaultEndpoint(chosen.Item2, 0); // Console
            policy.SetDefaultEndpoint(chosen.Item2, 1); // Multimedia
            policy.SetDefaultEndpoint(chosen.Item2, 2); // Communications
            UnmuteAndEnsureAudible(chosen.Item1);

            Console.WriteLine("{\\"ok\\":true,\\"id\\":\\"" + Escape(chosen.Item2) + "\\",\\"name\\":\\"" + Escape(chosen.Item3) + "\\"}");
            return 0;
        }

        var sb = new StringBuilder();
        sb.Append("{\\"ok\\":true,\\"devices\\":[");
        for (int i = 0; i < items.Count; i++) {
            var it = items[i];
            if (i > 0) sb.Append(",");
            sb.Append("{\\"id\\":\\"").Append(Escape(it.Item2))
              .Append("\\",\\"name\\":\\"").Append(Escape(it.Item3))
              .Append("\\",\\"isDefault\\":").Append(string.Equals(it.Item2, defId, StringComparison.OrdinalIgnoreCase) ? "true" : "false")
              .Append(",\\"isMuted\\":").Append(it.Item4 ? "true" : "false")
              .Append(",\\"volume\\":").Append(it.Item5)
              .Append("}");
        }
        sb.Append("]}");
        Console.WriteLine(sb.ToString());
        return 0;
    }
}
`;

let compilePromise = null;

function ensureHelperCompiled() {
    if (process.platform !== "win32") return Promise.resolve(false);
    if (fs.existsSync(HELPER_EXE) && fs.existsSync(HELPER_CS)) {
        try {
            const existing = fs.readFileSync(HELPER_CS, "utf8");
            if (existing === HELPER_SOURCE) return Promise.resolve(true);
        } catch {
            // recompile
        }
    }
    if (compilePromise) return compilePromise;

    compilePromise = new Promise((resolve) => {
        if (!fs.existsSync(CSC_PATH)) {
            resolve(false);
            return;
        }
        try {
            fs.writeFileSync(HELPER_CS, HELPER_SOURCE, "utf8");
        } catch {
            resolve(false);
            return;
        }
        execFile(
            CSC_PATH,
            ["/nologo", "/optimize+", `/out:${HELPER_EXE}`, HELPER_CS],
            { windowsHide: true, timeout: 15000 },
            (err) => {
                compilePromise = null;
                resolve(!err && fs.existsSync(HELPER_EXE));
            }
        );
    });
    return compilePromise;
}

function runHelper(args) {
    return new Promise(async (resolve, reject) => {
        const ready = await ensureHelperCompiled();
        if (!ready) {
            return reject(new Error("Windows audio helper unavailable"));
        }
        execFile(HELPER_EXE, args, { windowsHide: true, timeout: 5000 }, (err, stdout, stderr) => {
            const text = (stdout || "").trim();
            if (text) {
                try {
                    const parsed = JSON.parse(text);
                    return resolve(parsed);
                } catch {
                    // fall through
                }
            }
            if (err) {
                return reject(new Error((stderr || err.message || "Audio helper failed").trim()));
            }
            reject(new Error("Empty response from audio helper"));
        });
    });
}

export async function listWindowsMicrophones() {
    try {
        const res = await runHelper(["list"]);
        return Array.isArray(res?.devices) ? res.devices : [];
    } catch {
        return [];
    }
}

export async function setWindowsDefaultMicrophone(idOrName) {
    const clean = String(idOrName || "")
        .replace(/^(Default|Communications)\s*-\s*/i, "")
        .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "")
        .trim();
    if (!clean) {
        throw new Error("Microphone identifier or name is required");
    }
    const res = await runHelper(["set", clean]);
    if (!res?.ok) {
        throw new Error(res?.error || "Could not switch default Windows microphone");
    }
    return res;
}
