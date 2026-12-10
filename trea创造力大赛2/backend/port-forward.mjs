/**
 * 在路由器上添加/删除 8787 端口映射（依赖路由器开启 UPnP）
 *
 *   node backend/port-forward.mjs add
 *   node backend/port-forward.mjs remove
 *
 * 成功后，外网可通过 http://<公网IP>:8787 访问本机服务。
 */

import dgram from 'node:dgram'
import os from 'node:os'

const RAW_ACTION = process.argv[2]
const ACTION = RAW_ACTION === 'remove' ? 'remove' : RAW_ACTION === 'status' ? 'status' : 'add'
const PORT = Number(process.env.PORT || 8787)
const DESCRIPTION = 'Paihuo'
const LEASE_SECONDS = 0

function localIPv4() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal && net.address.startsWith('192.168.')) {
        return net.address
      }
    }
  }
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address
    }
  }
  throw new Error('找不到本机局域网 IPv4')
}

function discover() {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4')
    const query = Buffer.from(
      'M-SEARCH * HTTP/1.1\r\n' +
        'HOST: 239.255.255.250:1900\r\n' +
        'MAN: "ssdp:discover"\r\n' +
        'MX: 2\r\n' +
        'ST: urn:schemas-upnp-org:device:InternetGatewayDevice:1\r\n\r\n',
    )

    const timer = setTimeout(() => {
      socket.close()
      reject(new Error('没有发现支持 UPnP 的路由器'))
    }, 5000)

    socket.on('message', (data) => {
      const text = data.toString('utf8')
      const match = /^location:\s*(.+)$/im.exec(text)
      if (!match) return
      clearTimeout(timer)
      socket.close()
      resolve(match[1].trim())
    })

    socket.bind(() => {
      socket.setBroadcast(true)
      socket.send(query, 1900, '239.255.255.250')
    })
  })
}

async function findControlUrl(location) {
  const response = await fetch(location)
  if (!response.ok) throw new Error(`读取路由器描述失败：${response.status}`)
  const xml = await response.text()

  const services = [...xml.matchAll(/<service>([\s\S]*?)<\/service>/gi)].map((match) => match[1])
  const target = services.find((service) => /WAN(IP|PPP)Connection/.test(service))
  if (!target) throw new Error('路由器没有暴露 WAN 连接服务')

  const type = /<serviceType>([^<]+)<\/serviceType>/i.exec(target)?.[1]?.trim()
  const control = /<controlURL>([^<]+)<\/controlURL>/i.exec(target)?.[1]?.trim()
  if (!type || !control) throw new Error('无法解析路由器控制地址')

  const base = new URL(location)
  return {
    serviceType: type.replace(/^urn:upnp-org:service:/, 'urn:schemas-upnp-org:service:'),
    controlUrl: new URL(control, base).toString(),
  }
}

async function callAction({ controlUrl, serviceType }, action, body) {
  const soap = `<?xml version="1.0"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body>
    <u:${action} xmlns:u="${serviceType}">
      ${body}
    </u:${action}>
  </s:Body>
</s:Envelope>`

  const response = await fetch(controlUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset="utf-8"',
      SOAPAction: `"${serviceType}#${action}"`,
    },
    body: soap,
  })

  const text = await response.text()
  if (!response.ok) {
    throw new Error(text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || `HTTP ${response.status}`)
  }
  return text
}

const location = await discover()
const service = await findControlUrl(location)
const internalClient = localIPv4()

if (ACTION === 'status') {
  const external = await callAction(service, 'GetExternalIPAddress', '')
  const wanIp = /<NewExternalIPAddress>([^<]*)<\/NewExternalIPAddress>/i.exec(external)?.[1] ?? '未知'
  console.log(`路由器 WAN IP：${wanIp}`)
  try {
    const mapping = await callAction(
      service,
      'GetSpecificPortMappingEntry',
      `<NewRemoteHost></NewRemoteHost>
       <NewExternalPort>${PORT}</NewExternalPort>
       <NewProtocol>TCP</NewProtocol>`,
    )
    const client = /<NewInternalClient>([^<]*)<\/NewInternalClient>/i.exec(mapping)?.[1] ?? '未知'
    const enabled = /<NewEnabled>([^<]*)<\/NewEnabled>/i.exec(mapping)?.[1] ?? '未知'
    console.log(`端口映射：TCP ${PORT} -> ${client}，启用=${enabled}`)
  } catch {
    console.log(`端口映射：TCP ${PORT} 不存在`)
  }
} else if (ACTION === 'remove') {
  await callAction(
    service,
    'DeletePortMapping',
    `<NewRemoteHost></NewRemoteHost>
     <NewExternalPort>${PORT}</NewExternalPort>
     <NewProtocol>TCP</NewProtocol>`,
  )
  console.log(`已删除端口映射：TCP ${PORT}`)
} else {
  await callAction(
    service,
    'AddPortMapping',
    `<NewRemoteHost></NewRemoteHost>
     <NewExternalPort>${PORT}</NewExternalPort>
     <NewProtocol>TCP</NewProtocol>
     <NewInternalPort>${PORT}</NewInternalPort>
     <NewInternalClient>${internalClient}</NewInternalClient>
     <NewEnabled>1</NewEnabled>
     <NewPortMappingDescription>${DESCRIPTION}</NewPortMappingDescription>
     <NewLeaseDuration>${LEASE_SECONDS}</NewLeaseDuration>`,
  )
  console.log(`端口映射已添加：外网 TCP ${PORT} -> ${internalClient}:${PORT}`)
}
