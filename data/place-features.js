// Structured projections of already published editorial facts; not new verification.
export default {
  "schemaVersion": 1,
  "definitions": {
    "pool": {
      "label": "Бассейн",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "heated_pool": {
      "label": "Подогреваемый бассейн",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "sauna": {
      "label": "Баня",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "hammam": {
      "label": "Хамам",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "plunge_pool": {
      "label": "Купель",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure",
        "nature",
        "history"
      ]
    },
    "food": {
      "label": "Питание на месте",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure",
        "culture",
        "nature",
        "museums"
      ]
    },
    "parking": {
      "label": "Парковка",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "free_parking": {
      "label": "Бесплатная парковка",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "pets_allowed": {
      "label": "Можно с животными",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "own_tent": {
      "label": "Можно со своей палаткой",
      "group": "stay",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "nature"
      ]
    },
    "motorhome": {
      "label": "Места для автодомов",
      "group": "stay",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "nature"
      ]
    },
    "toilet": {
      "label": "Туалет",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "shower": {
      "label": "Душ",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "electricity": {
      "label": "Подключение электричества",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "nature"
      ]
    },
    "kitchen": {
      "label": "Кухня",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay"
      ]
    },
    "grill_area": {
      "label": "Зона приготовления пищи",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "fishing_allowed": {
      "label": "Разрешена рыбалка",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 30,
      "categories": [
        "stay",
        "nature",
        "leisure"
      ]
    },
    "permit_required": {
      "label": "Требуется разрешение",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 30
    },
    "guided_tours": {
      "label": "Экскурсии",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "bicycle_rental": {
      "label": "Прокат велосипедов",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "skate_rental": {
      "label": "Прокат коньков",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "leisure"
      ]
    },
    "playground": {
      "label": "Детская площадка",
      "group": "family",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "outdoor_fitness": {
      "label": "Уличные тренажёры",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 180,
      "categories": [
        "leisure"
      ]
    },
    "gazebo": {
      "label": "Беседка",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "bike_parking": {
      "label": "Велопарковка",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "indoor_visit": {
      "label": "Посещение в помещении",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "wheelchair_access": {
      "label": "Доступный вход для кресла-коляски",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "free_entry": {
      "label": "Бесплатный вход",
      "group": "price",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "day_visit": {
      "label": "Дневное посещение без ночёвки",
      "group": "stay",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "distance_km": {
      "label": "Протяжённость",
      "group": "activity",
      "type": "number",
      "unit": "км",
      "min": 0.001,
      "max": 10000,
      "maxAgeDays": 365,
      "categories": [
        "nature"
      ]
    },
    "beds": {
      "label": "Спальных мест",
      "group": "stay",
      "type": "integer",
      "unit": "мест",
      "min": 1,
      "max": 10000,
      "maxAgeDays": 90,
      "categories": [
        "stay"
      ]
    }
  },
  "records": {
    "kalinino-solnechny": {
      "pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "visit-spa-rules",
          "text": "Комплекс описывает крытую термальную зону и подогреваемый открытый бассейн. Условия доступа зависят от тарифа."
        }
      },
      "heated_pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "visit-spa-rules",
          "text": "Комплекс описывает крытую термальную зону и подогреваемый открытый бассейн. Условия доступа зависят от тарифа."
        }
      }
    },
    "chigorak-lepota": {
      "pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release18-lepota",
          "text": "Комплекс предлагает русскую баню и хамам с бассейнами. Тип бани и время визита согласуйте при бронировании."
        }
      },
      "sauna": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release18-lepota",
          "text": "Комплекс предлагает русскую баню и хамам с бассейнами. Тип бани и время визита согласуйте при бронировании."
        }
      },
      "hammam": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release18-lepota",
          "text": "Комплекс предлагает русскую баню и хамам с бассейнами. Тип бани и время визита согласуйте при бронировании."
        }
      },
      "food": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "format",
          "source": "release18-lepota",
          "text": "На сайте комплекса также указаны кафе и варианты ночлега. Условия размещения и отдельного банного визита уточняются у площадки."
        }
      }
    },
    "bsk-hoper-base": {
      "sauna": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-q-zaton",
          "text": "На сайте базы указаны кедровая баня, купель и гриль-домики. Возможность дневного визита уточняйте у базы."
        }
      },
      "plunge_pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-q-zaton",
          "text": "На сайте базы указаны кедровая баня, купель и гриль-домики. Возможность дневного визита уточняйте у базы."
        }
      },
      "grill_area": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-q-zaton",
          "text": "На сайте базы указаны кедровая баня, купель и гриль-домики. Возможность дневного визита уточняйте у базы."
        }
      }
    },
    "hoper-reserve-camping": {
      "own_tent": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "hoper-stay",
          "text": "Площадка для своей палатки, столы, скамьи, туалет, дровник и кострище."
        }
      },
      "toilet": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "hoper-stay",
          "text": "Площадка для своей палатки, столы, скамьи, туалет, дровник и кострище."
        }
      },
      "pets_allowed": {
        "value": false,
        "status": "reported",
        "evidence": {
          "fact": "restrictions",
          "source": "hoper-stay",
          "text": "Рыбалка и размещение с животными запрещены. Открытый огонь запрещают при IV и V классе пожарной опасности."
        }
      },
      "fishing_allowed": {
        "value": false,
        "status": "reported",
        "evidence": {
          "fact": "restrictions",
          "source": "hoper-stay",
          "text": "Рыбалка и размещение с животными запрещены. Открытый огонь запрещают при IV и V классе пожарной опасности."
        }
      },
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-permit",
          "text": "Перед ночёвкой оформите разрешение на размещение в заповеднике."
        }
      }
    },
    "hoper-serebryanka": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-permit",
          "text": "Запросите разрешение на посещение заповедника вместе с бронированием."
        }
      },
      "beds": {
        "value": 6,
        "status": "reported",
        "evidence": {
          "fact": "rooms",
          "source": "hoper-stay",
          "text": "По данным заповедника, в гостевом доме шесть спальных мест в двух комнатах. Есть кухня и туалет. Проверьте наличие мест на выбранную дату."
        }
      },
      "kitchen": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "rooms",
          "source": "hoper-stay",
          "text": "По данным заповедника, в гостевом доме шесть спальных мест в двух комнатах. Есть кухня и туалет. Проверьте наличие мест на выбранную дату."
        }
      },
      "toilet": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "rooms",
          "source": "hoper-stay",
          "text": "По данным заповедника, в гостевом доме шесть спальных мест в двух комнатах. Есть кухня и туалет. Проверьте наличие мест на выбранную дату."
        }
      }
    },
    "hoper-kutikha": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-permit",
          "text": "Запросите разрешение на посещение заповедника вместе с бронированием."
        }
      }
    },
    "hoper-legends-trail": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-routes",
          "text": "Нужно разрешение на посещение маршрута."
        }
      }
    },
    "tour-de-hoper": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-routes",
          "text": "Оформите разрешение перед поездкой."
        }
      },
      "distance_km": {
        "value": 26,
        "status": "reported",
        "evidence": {
          "fact": "distance",
          "source": "hoper-routes",
          "text": "26 км на велосипеде."
        }
      }
    },
    "hoper-kayak-route": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "restrictions",
          "source": "hoper-routes",
          "text": "Проход возможен на безмоторных судах с разрешением. Стоянки для участников сплава и подъезд к кемпингам проверяйте отдельно."
        }
      }
    },
    "varvarino-nature-museum": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "booking",
          "source": "hoper-museum",
          "text": "Экскурсию можно согласовать с отделом экологического просвещения."
        }
      }
    },
    "balashov-local-museum": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "booking",
          "source": "balashov-museum-tours",
          "text": "Контакт основного здания для вопросов об экскурсии"
        }
      }
    },
    "povorino-local-museum": {
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "location",
          "source": "povorino-museum",
          "text": "При музее на Советской, 28А билетная площадка отмечает бесплатную парковку."
        }
      },
      "free_parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "location",
          "source": "povorino-museum",
          "text": "При музее на Советской, 28А билетная площадка отмечает бесплатную парковку."
        }
      }
    },
    "bsk-stay-russia": {
      "food": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "food",
          "source": "hotel-russia-visit",
          "text": "Завтрак в формате шведского стола 07:00–11:00 по данным гостиницы. Условия питания зависят от тарифа."
        }
      }
    },
    "bsk-city-park": {
      "food": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bsk-public-park",
          "text": "В парке есть аллеи, кафе и детские, семейные и другие аттракционы. Работу конкретного аттракциона сверяйте по сезону."
        }
      }
    },
    "bsk-iceberg": {
      "skate_rental": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "equipment",
          "source": "bgo-release-fc-ice-local",
          "text": "При открытии арены в феврале 2024 года работал прокат коньков. Перед визитом уточните работу проката и наличие вашего размера."
        },
        "observedPeriod": "2024-02"
      }
    },
    "povorino-yubileyny-square": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "povorino-squares",
          "text": "При благоустройстве сквера на улице Свободы появились качели, детская площадка и пешеходная зона."
        }
      },
      "parking": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "parking",
          "source": "povorino-squares",
          "text": "В публикации о благоустройстве указана парковка при сквере."
        }
      }
    },
    "bsk-airport-square": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве сделали детскую и спортивную площадки, установили скамейки и освещение."
        }
      }
    },
    "bsk-feniks-square": {
      "outdoor_fitness": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При открытии в сквере были игровое оборудование, уличные тренажёры и места для отдыха."
        }
      }
    },
    "gubari-step-health": {
      "outdoor_fitness": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "equipment",
          "source": "bgo-release-gubari23",
          "text": "На момент открытия были установлены уличные тренажёры, рукоход и брусья."
        }
      }
    },
    "chigorak-village-park": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве открыли детскую игровую зону и площадку для сельских мероприятий."
        }
      }
    },
    "ulyanovka-ulyana-square": {
      "bike_parking": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве сделали сцену, прогулочную зону, велопарковку и беседки."
        }
      },
      "gazebo": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве сделали сцену, прогулочную зону, велопарковку и беседки."
        }
      }
    },
    "bsk-prokhorovsky-square": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "release16-prok-landscaping",
          "text": "В 2022 году РИА «Воронеж» описывало в сквере скамейки, детские игровые зоны и фигуры сказочных персонажей."
        },
        "observedPeriod": "2022"
      }
    },
    "makhrovka-health-park": {
      "outdoor_fitness": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "release18-bgo-parks",
          "text": "По сообщению об открытии, площадку оборудовали турниками и тренажёрами."
        }
      }
    }
  }
};
