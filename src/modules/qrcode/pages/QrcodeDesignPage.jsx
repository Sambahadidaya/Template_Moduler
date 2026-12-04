import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import {
  listQrCodes,
  listQrDesignTemplates,
} from '@modules/qrcode/services/qrcode.service';
import { QrcodeDesignerWorkspace } from '@modules/qrcode/components/QrcodeDesignerWorkspace';

export default async function QrcodeDesignPage() {
  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode/design',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [templates, sampleQrCodes] = await Promise.all([
    listQrDesignTemplates(),
    listQrCodes({ limit: 15 }),
  ]);

  return (
    <QrcodeDesignerWorkspace
      initialTemplates={templates}
      sampleQrCodes={sampleQrCodes}
      permissions={guard.permissions}
    />
  );
}
