package s3

import "strings"

// S3ProviderSpec describes a supported S3 or S3-compatible object storage provider
// and its required fields for Host Manager & backend validation.
type S3ProviderSpec struct {
	ID                         string `json:"id"`
	Name                       string `json:"name"`
	EndpointRequired           bool   `json:"endpoint_required"`
	LocationConstraintRequired bool   `json:"location_constraint_required"`
	DefaultEndpoint            string `json:"default_endpoint,omitempty"`
	EndpointPlaceholder        string `json:"endpoint_placeholder"`
	DefaultRegion              string `json:"default_region,omitempty"`
	LocationPlaceholder        string `json:"location_placeholder,omitempty"`
}

// Providers lists all 33 supported S3 and S3-compatible storage providers.
var Providers = []S3ProviderSpec{
	{
		ID:                  "aws",
		Name:                "Amazon S3",
		EndpointRequired:    false,
		DefaultEndpoint:     "https://s3.amazonaws.com",
		EndpointPlaceholder: "https://s3.amazonaws.com (optional — auto-derived from region)",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 (optional)",
	},
	{
		ID:                  "idrive",
		Name:                "IDrive e2",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://xxxx.la.idrivee2-2.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "Region (optional)",
	},
	{
		ID:                  "cloudflare",
		Name:                "Cloudflare R2",
		EndpointRequired:    true,
		EndpointPlaceholder: "https://<account_id>.r2.cloudflarestorage.com",
		DefaultRegion:       "auto",
		LocationPlaceholder: "auto (optional)",
	},
	{
		ID:                  "minio",
		Name:                "MinIO",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://play.min.io or http://127.0.0.1:9000",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 (optional)",
	},
	{
		ID:                  "stackpath",
		Name:                "StackPath",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.us-east-2.stackpathstorage.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-2 (optional)",
	},
	{
		ID:                  "ceph",
		Name:                "Ceph",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.your-ceph-rgw.example.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "Region (optional)",
	},
	{
		ID:                  "other",
		Name:                "Other S3 Compatible",
		EndpointRequired:    true,
		EndpointPlaceholder: "https://s3.example.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 (optional)",
	},
	{
		ID:                  "ionos",
		Name:                "IONOS",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3-eu-central-1.ionoscloud.com",
		DefaultRegion:       "eu-central-1",
		LocationPlaceholder: "eu-central-1 (optional)",
	},
	{
		ID:                  "huaweiobs",
		Name:                "Huawei OBS",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://obs.ap-southeast-1.myhuaweicloud.com",
		DefaultRegion:       "ap-southeast-1",
		LocationPlaceholder: "ap-southeast-1 (optional)",
	},
	{
		ID:                  "alibaba",
		Name:                "Alibaba Cloud OSS",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://oss-cn-hangzhou.aliyuncs.com",
		DefaultRegion:       "cn-hangzhou",
		LocationPlaceholder: "oss-cn-hangzhou (optional)",
	},
	{
		ID:                  "tencentcos",
		Name:                "Tencent Cloud COS",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://cos.ap-guangzhou.myqcloud.com",
		DefaultRegion:       "ap-guangzhou",
		LocationPlaceholder: "ap-guangzhou (optional)",
	},
	{
		ID:                  "linode",
		Name:                "Linode",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://us-east-1.linodeobjects.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 (optional)",
	},
	{
		ID:                  "gcs",
		Name:                "Google Cloud Storage S3",
		EndpointRequired:    true,
		DefaultEndpoint:     "https://storage.googleapis.com",
		EndpointPlaceholder: "https://storage.googleapis.com",
		DefaultRegion:       "auto",
		LocationPlaceholder: "US / EU / ASIA (optional)",
	},
	{
		ID:                  "digitalocean",
		Name:                "DigitalOcean",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://nyc3.digitaloceanspaces.com",
		DefaultRegion:       "nyc3",
		LocationPlaceholder: "nyc3 / sgp1 / fra1 (optional)",
	},
	{
		ID:                  "ibmcos",
		Name:                "IBM COS",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.us-south.cloud-object-storage.appdomain.cloud",
		DefaultRegion:       "us-south",
		LocationPlaceholder: "us-south-standard (optional)",
	},
	{
		ID:                  "synologyc2",
		Name:                "Synology C2",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://us-001.s3.synologyc2.net",
		DefaultRegion:       "us-001",
		LocationPlaceholder: "us-001 / eu-001 (optional)",
	},
	{
		ID:                  "lyvecloud",
		Name:                "Seagate Lyve",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.us-east-1.lyvecloud.seagate.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 (optional)",
	},
	{
		ID:                  "arvan",
		Name:                "Arvan",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.ir-thr-at1.arvanstorage.ir",
		DefaultRegion:       "ir-thr-at1",
		LocationPlaceholder: "ir-thr-at1 (optional)",
	},
	{
		ID:                  "wasabi",
		Name:                "Wasabi",
		EndpointRequired:    true,
		DefaultEndpoint:     "https://s3.wasabisys.com",
		EndpointPlaceholder: "e.g. https://s3.wasabisys.com or https://s3.eu-central-1.wasabisys.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 / eu-central-1 (optional)",
	},
	{
		ID:                  "scaleway",
		Name:                "Scaleway",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.fr-par.scw.cloud",
		DefaultRegion:       "fr-par",
		LocationPlaceholder: "fr-par / nl-ams / pl-waw (optional)",
	},
	{
		ID:                  "selectel",
		Name:                "Selectel",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.storage.selcloud.ru",
		DefaultRegion:       "ru-1",
		LocationPlaceholder: "ru-1 (optional)",
	},
	{
		ID:                  "storj",
		Name:                "Storj",
		EndpointRequired:    true,
		DefaultEndpoint:     "https://gateway.storjshare.io",
		EndpointPlaceholder: "https://gateway.storjshare.io",
		DefaultRegion:       "global",
		LocationPlaceholder: "global (optional)",
	},
	{
		ID:                  "outscale",
		Name:                "Outscale",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://oos.eu-west-2.outscale.com",
		DefaultRegion:       "eu-west-2",
		LocationPlaceholder: "eu-west-2 (optional)",
	},
	{
		ID:                  "magalu",
		Name:                "Magalu",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://br-se1.magaluobjects.com",
		DefaultRegion:       "br-se1",
		LocationPlaceholder: "br-se1 (optional)",
	},
	{
		ID:                  "leviia",
		Name:                "Leviia",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.leviia.com",
		DefaultRegion:       "fr-par",
		LocationPlaceholder: "fr-par (optional)",
	},
	{
		ID:                  "liara",
		Name:                "Liara",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://storage.iran.liara.space",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "Region (optional)",
	},
	{
		ID:                  "rackcorp",
		Name:                "RackCorp",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.rackcorp.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "Region (optional)",
	},
	{
		ID:                  "seaweedfs",
		Name:                "SeaweedFS",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. http://127.0.0.1:8333",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "Region (optional)",
	},
	{
		ID:                  "dreamhost",
		Name:                "DreamHost",
		EndpointRequired:    true,
		DefaultEndpoint:     "https://objects-us-east-1.dream.io",
		EndpointPlaceholder: "https://objects-us-east-1.dream.io",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 (optional)",
	},
	{
		ID:                  "petabox",
		Name:                "Petabox",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. https://s3.petabox.io",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "Region (optional)",
	},
	{
		ID:                  "s3_server",
		Name:                "Custom S3 Server",
		EndpointRequired:    true,
		EndpointPlaceholder: "e.g. http://127.0.0.1:9000 or https://s3.mydomain.com",
		DefaultRegion:       "us-east-1",
		LocationPlaceholder: "us-east-1 (optional)",
	},
	{
		ID:                         "chinamobile",
		Name:                       "China Mobile",
		EndpointRequired:           true,
		LocationConstraintRequired: true,
		EndpointPlaceholder:        "e.g. https://eos-beijing-1.cmecloud.cn",
		DefaultRegion:              "beijing-1",
		LocationPlaceholder:        "Required — e.g. beijing-1 / guangzhou-3",
	},
	{
		ID:                         "qiniu",
		Name:                       "Qiniu",
		EndpointRequired:           true,
		LocationConstraintRequired: true,
		EndpointPlaceholder:        "e.g. https://s3.cn-east-1.qiniucs.com",
		DefaultRegion:              "cn-east-1",
		LocationPlaceholder:        "Required — e.g. cn-east-1 / cn-north-1 / cn-south-1",
	},
}

// ListProviders returns a copy of all 33 S3-compatible provider specifications.
func ListProviders() []S3ProviderSpec {
	out := make([]S3ProviderSpec, len(Providers))
	copy(out, Providers)
	return out
}

// GetProviderSpec resolves an S3 provider specification by ID or name (case-insensitive).
func GetProviderSpec(idOrName string) (S3ProviderSpec, bool) {
	norm := strings.ToLower(strings.TrimSpace(idOrName))
	if norm == "" {
		return Providers[0], true // Amazon S3 default
	}
	for _, p := range Providers {
		if p.ID == norm || strings.EqualFold(p.Name, norm) {
			return p, true
		}
	}
	return S3ProviderSpec{}, false
}
