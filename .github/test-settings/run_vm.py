#!/usr/bin/env python3
"""Temporary: installs Windows in a virtual machine, as it comes, for pictures
of Settings' pages.

It presses a key for the Windows ISO to boot, takes a picture of the screen
every minute, and prints what the scripts inside say on the serial port. The
account signs in by itself; if it hasn't a few minutes after Setup is done,
it types the password at the sign-in screen, the way a person would. It ends
when the virtual machine shuts down, which Shots.ps1 does once it's taken its
pictures, or when Shots.ps1 has gone quiet or run out of time.
"""
import os
import socket
import subprocess
import sys
import time
import uuid

VM = sys.argv[1]
PASSWORD = 'OpenWin2026'
TIME_LIMIT = 320 * 60
SHOTS = os.path.join(VM, 'shots')
SERIAL = os.path.join(VM, 'serial.log')
MONITOR = os.path.join(VM, 'monitor.sock')
os.makedirs(SHOTS, exist_ok=True)
start = time.time()


def say(text):
    elapsed = int(time.time() - start)
    print(f'[{elapsed // 60:3d}:{elapsed % 60:02d}] {text}', flush=True)


class Monitor:
    """QEMU's human monitor, on a Unix socket."""

    def __init__(self, path):
        for _ in range(150):
            try:
                self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
                self.sock.connect(path)
                break
            except OSError:
                time.sleep(0.2)
        else:
            sys.exit("Couldn't connect to QEMU's monitor.")
        self.sock.settimeout(10)
        self.read()

    def read(self):
        data = b''
        try:
            while not data.endswith(b'(qemu) '):
                chunk = self.sock.recv(65536)
                if not chunk:
                    break
                data += chunk
        except socket.timeout:
            pass
        return data.decode(errors='replace')

    def run(self, line):
        self.sock.sendall((line + '\n').encode())
        return self.read()


def type_text(monitor, text):
    for char in text:
        key = 'shift-' + char.lower() if char.isupper() else char
        monitor.run(f'sendkey {key}')
        time.sleep(0.2)


command = [
    'qemu-system-x86_64', '-enable-kvm', '-machine', 'q35',
    '-cpu', 'host,hv_relaxed,hv_vapic,hv_spinlocks=0x1fff,hv_time', '-smp', '4', '-m', '8192',
    # A serial number and UUID of its own: with QEMU's, Windows found a company's
    # Autopilot profile online and asked for a work account.
    '-smbios', f'type=1,manufacturer=OpenWin,product=Test,serial={uuid.uuid4().hex[:12].upper()},uuid={uuid.uuid4()}',
    '-drive', 'if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd',
    '-drive', f'if=pflash,format=raw,file={VM}/OVMF_VARS.fd',
    '-device', 'ahci,id=ahci',
    '-drive', f'file={VM}/disk.qcow2,if=none,id=disk,format=qcow2,cache=unsafe,discard=unmap',
    '-device', 'ide-hd,drive=disk,bus=ahci.0,bootindex=1',
    '-drive', f'file={VM}/win.iso,if=none,id=windows,media=cdrom,readonly=on',
    '-device', 'ide-cd,drive=windows,bus=ahci.1,bootindex=0',
    '-drive', f'file={VM}/openwin.iso,if=none,id=openwin,media=cdrom,readonly=on',
    '-device', 'ide-cd,drive=openwin,bus=ahci.2',
    '-device', 'qemu-xhci', '-device', 'usb-mouse',
    '-device', 'VGA,xres=1920,yres=1080', '-display', 'none',
    '-nic', 'user,model=e1000e',
    '-serial', f'file:{SERIAL}',
    '-monitor', f'unix:{MONITOR},server,nowait',
    '-rtc', 'base=localtime',
]
say(' '.join(command))
vm = subprocess.Popen(command)
monitor = Monitor(MONITOR)


def serial_text():
    try:
        with open(SERIAL, 'rb') as serial:
            return serial.read().decode(errors='replace')
    except OSError:
        return ''


# The Windows ISO's loader boots it only if a key is pressed within a few
# seconds of the firmware starting it, which the firmware reports on the serial
# port. Keys pressed later would go to Setup's window, so press them only then,
# and start over if the firmware found nothing to boot.
for attempt in range(1, 4):
    text = serial_text()
    starts, failures = text.count('starting Boot'), text.count('No bootable option')
    deadline = time.time() + 120
    while serial_text().count('starting Boot') == starts and time.time() < deadline:
        time.sleep(0.2)
    for _ in range(30):
        monitor.run('sendkey spc')
        time.sleep(0.25)
    time.sleep(20)
    if serial_text().count('No bootable option') == failures:
        say(f'Pressed a key for the Windows ISO to boot (attempt {attempt}).')
        break
    say('The firmware found nothing to boot, so restarting it.')
    monitor.run('system_reset')

image_format = 'png'
last_shot = 0
# The firmware finding nothing to boot from now on: Setup restarted the PC
# before it made the drive bootable.
boot_failures = serial_text().count('No bootable option')
unbootable = False
serial_seen = 0
setup_done = None
signed_in = False
last_message = time.time()
sign_ins = 0
last_sign_in = 0
collected = False
powered_down = None
while vm.poll() is None:
    now = time.time()
    if now - last_shot >= 60:
        last_shot = now
        name = os.path.join(SHOTS, f'{int(now - start):05d}.{image_format}')
        reply = monitor.run(f'screendump {name} -f {image_format}')
        if image_format == 'png' and ('rror' in reply or 'nvalid' in reply or not os.path.exists(name)):
            say(f'PNG screen dumps failed ({reply.strip()}), so PPM it is.')
            image_format = 'ppm'
        if not unbootable and serial_text().count('No bootable option') > boot_failures:
            unbootable = True
            say('The firmware found nothing to boot after Setup restarted the PC.')

    if os.path.exists(SERIAL):
        with open(SERIAL, 'rb') as serial:
            serial.seek(serial_seen)
            data = serial.read()
        lines = data.split(b'\n')
        # Keep an unfinished last line for later.
        serial_seen += len(data) - len(lines[-1])
        for raw in lines[:-1]:
            line = raw.decode(errors='replace').strip()
            if 'OPENWIN-TEST' not in line:
                continue
            message = line.split('OPENWIN-TEST', 1)[1].strip()
            last_message = time.time()
            say(f'VM: {message}')
            if message == 'setup complete':
                setup_done = time.time()
            elif message.startswith('signed in as'):
                signed_in = True
            elif message == 'collected':
                collected = True

    # The account signs in by itself. If Shots.ps1 hasn't said it has eight
    # minutes after Setup is done, sign in, and again every five minutes.
    if setup_done and not signed_in and sign_ins < 3 and now - setup_done > 480 and now - last_sign_in > 300:
        sign_ins += 1
        last_sign_in = now
        say(f'Signing in (attempt {sign_ins}).')
        monitor.run('sendkey spc')
        time.sleep(5)
        type_text(monitor, PASSWORD)
        monitor.run('sendkey ret')

    out_of_time = now - start > TIME_LIMIT
    # Nobody signed in, or Shots.ps1 went quiet: it says something for every
    # page, and its watchdog closes Settings if Settings stops answering.
    quiet = signed_in and now - last_message > 25 * 60
    stuck = unbootable or (setup_done and not signed_in and now - setup_done > 30 * 60) or quiet
    if (out_of_time or stuck) and not powered_down:
        say('Shots.ps1 went quiet, shutting the virtual machine down.' if quiet and not out_of_time else 'Out of time, shutting the virtual machine down.')
        powered_down = now
        monitor.run('system_powerdown')
    if powered_down and now - powered_down > 180:
        say('It did not shut down, so stopping it.')
        monitor.run('quit')
        break
    time.sleep(1)

vm.wait()
say(f'The virtual machine stopped. Setup done: {bool(setup_done)}, signed in: {signed_in}, collected: {collected}.')
sys.exit(0 if collected else 1)
